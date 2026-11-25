import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { getAdminSettings } from "@/lib/admin/settings";
import { DEFAULT_MODEL } from "@/lib/agents/models";
import { chargeCredit, refundCredit, reserveCredit, type CreditReservation } from "@/lib/billing";
import { parseAgentGraph } from "@/lib/agents/schema";
import {
  createAgentFromSpec,
  createWorkflowFromSpec,
  describeGraph,
  resolveAgentRef,
  updateAgentFromSpec,
  type WorkflowSpec,
} from "@/lib/build-chat/create";
import { buildChatSystemPrompt, buildChatTools } from "@/lib/build-chat/prompt";
import { runAgentOnce } from "@/lib/build-chat/run";
import { getByokClient } from "@/lib/byok";
import { prisma } from "@/lib/prisma";
import { describeRunError } from "@/lib/runtime/anthropic";
import { getAiClient } from "@/lib/runtime/provider";
import { getCurrentUser } from "@/lib/session";

const HISTORY_MESSAGES = 30;
const MAX_TOOL_ROUNDS = 8;

const bodySchema = z.object({
  chatId: z.string().min(1).nullish(),
  message: z.string().trim().min(1, "Message is required").max(8_000),
  /** The space the assistant builds into: a project id, or null = Personal. */
  space: z.string().min(1).nullish(),
  /** Agents-studio mode: the chat is about ONE standalone agent. */
  focusAgentId: z.string().min(1).nullish(),
});

function jsonError(status: number, error: string) {
  return Response.json({ error }, { status });
}

type BuildEvent =
  | { type: "chat"; chatId: string }
  | { type: "text"; text: string }
  | { type: "step"; label: string }
  | { type: "created"; agentId: string; name: string }
  | { type: "approval"; approvalId: string; agentName: string; nodeLabel: string; question: string; previewText: string }
  | { type: "done"; chatId: string }
  | { type: "error"; message: string };

/** The step rows shown in the chat's "Thought for …" block (n8n-style). */
const STEP_LABELS: Record<string, string> = {
  create_agent: "Creating agent",
  create_workflow: "Generating workflow",
  get_agent: "Reading workflow",
  update_agent: "Editing workflow",
  run_agent: "Running workflow",
  list_my_agents: "Listing your workflows",
};

/**
 * POST /api/build-chat — the Build-with-AI conversation.
 *
 * Streams SSE events while the assistant talks and, when it decides to,
 * creates real agents via the create_agent tool. One credit per user
 * message (BYOK runs are free), refunded if the assistant never replies.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in");

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return jsonError(400, body.error.issues[0]?.message ?? "Invalid request");

  const [userRow, adminSettings] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { role: true, suspended: true } }),
    getAdminSettings(),
  ]);
  if (userRow?.suspended) return jsonError(403, "This account is suspended. Contact the workspace owner.");
  const isStaff = userRow?.role === "owner" || userRow?.role === "support";
  if (adminSettings.maintenanceMode && !isStaff) {
    return jsonError(503, "BuilderAI is paused for maintenance. Try again soon.");
  }

  // The space selected in the chat's space bar: creations land there.
  let spaceProjectId: string | null = null;
  if (body.data.space) {
    const project = await prisma.project.findFirst({
      where: { id: body.data.space, userId: user.id },
      select: { id: true },
    });
    if (project) spaceProjectId = project.id;
  }

  // Focus mode: the Agents studio (kind "agent") or the editor's split-view
  // assistant (kind "workflow") — either way, one of the user's own agents.
  let focusAgent: { id: string; name: string; kind: string } | null = null;
  if (body.data.focusAgentId) {
    focusAgent = await prisma.agent.findFirst({
      where: { id: body.data.focusAgentId, userId: user.id },
      select: { id: true, name: true, kind: true },
    });
    if (!focusAgent) return jsonError(404, "Agent not found");
  }

  // Find or create the build chat, then save the user's message.
  let chat = body.data.chatId
    ? await prisma.builderChat.findFirst({ where: { id: body.data.chatId, userId: user.id } })
    : null;
  if (body.data.chatId && !chat) return jsonError(404, "Chat not found");
  chat ??= await prisma.builderChat.create({
    data: {
      userId: user.id,
      title: focusAgent
        ? (focusAgent.kind === "agent" ? `Agent: ${focusAgent.name}` : focusAgent.name).slice(0, 80)
        : body.data.message.slice(0, 80),
    },
  });
  const chatId = chat.id;

  const byokClient = await getByokClient(user.id);
  let credit: CreditReservation | null = null;
  if (!byokClient) {
    const reserved = await reserveCredit(user.id);
    if (!reserved.ok) return jsonError(402, reserved.error);
    credit = reserved.reservation;
  }

  await prisma.builderMessage.create({ data: { chatId, role: "user", content: body.data.message } });
  const previous = await prisma.builderMessage.findMany({
    where: { chatId },
    orderBy: { createdAt: "desc" },
    take: HISTORY_MESSAGES,
  });
  const history: Anthropic.Beta.BetaMessageParam[] = previous
    .reverse()
    .map((m) => ({ role: m.role, content: m.content }));

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: BuildEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          closed = true;
        }
      };
      let settled = false;
      try {
        send({ type: "chat", chatId });
        const client = byokClient ?? (await getAiClient());
        const agents = await prisma.agent.findMany({
          where: { userId: user.id },
          select: { name: true },
          orderBy: { createdAt: "asc" },
          take: 50,
        });
        const system =
          buildChatSystemPrompt(agents) +
          (focusAgent
            ? focusAgent.kind === "agent"
              ? `\n\nFOCUS: The user is in the Agents studio, working on ONE standalone agent: "${focusAgent.name}" (id ${focusAgent.id}). Everything they say is about THIS agent. Use get_agent with its id to see it, and update_agent to change its instructions, model or tools. Do NOT create a new agent or workflow unless they clearly ask for a separate one.`
              : `\n\nFOCUS: The user opened this workflow in the split-view assistant from its editor: "${focusAgent.name}" (id ${focusAgent.id}). The workflow's canvas is on screen beside this chat and refreshes after your changes. Everything they say is about THIS workflow. Use get_agent with its id to see its blocks, and update_agent to rename it, change a block, or rebuild its flow. Do NOT create a new workflow or agent unless they clearly ask for a separate one.`
            : "");
        const tools = buildChatTools();
        const messages: Anthropic.Beta.BetaMessageParam[] = [...history];

        let replyText = "";
        let createdAgentId: string | null = null;
        let anyToolCalled = false;
        // Small models sometimes describe the agent instead of calling the
        // tool. If the user clearly asked to build and no tool was called,
        // nudge once and let the model actually do it.
        const looksLikeBuild = /(build|create|make|banao|banaw|বানা|তৈরি|run it|chalao|bodlao|edit kore|update kore)/i.test(
          body.data.message,
        );
        let nudged = false;

        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          const response = await client.beta.messages.create({
            model: DEFAULT_MODEL,
            max_tokens: 4096,
            system,
            messages,
            tools: tools as unknown as Anthropic.Beta.BetaTool[],
          });
          const text = response.content
            .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
            .map((b) => b.text)
            .join("\n")
            .trim();
          if (text) {
            replyText = replyText ? `${replyText}\n\n${text}` : text;
            send({ type: "text", text });
          }
          const toolUses = response.content.filter(
            (b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use",
          );
          if (toolUses.length === 0) {
            if (!nudged && !anyToolCalled && looksLikeBuild) {
              nudged = true;
              messages.push({ role: "assistant", content: response.content });
              messages.push({
                role: "user",
                content:
                  "[System note: the user asked you to build, change or run something, but you have not called any tool yet. Text alone does nothing. Call the matching tool now (create_agent, create_workflow, update_agent or run_agent) to actually do it, then confirm briefly.]",
              });
              continue;
            }
            break;
          }
          anyToolCalled = true;

          messages.push({ role: "assistant", content: response.content });
          const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
          for (const call of toolUses) {
            send({ type: "step", label: STEP_LABELS[call.name] ?? "Working" });
            if (call.name === "create_agent") {
              const input = call.input as {
                name: string;
                description: string;
                system_prompt: string;
                tools: string[];
                welcome_message?: string;
              };
              const created = await createAgentFromSpec(user.id, {
                name: input.name ?? "Untitled agent",
                description: input.description ?? "",
                systemPrompt: input.system_prompt ?? "",
                tools: Array.isArray(input.tools) ? input.tools : [],
                welcomeMessage: input.welcome_message,
                projectId: spaceProjectId,
              });
              if (created.ok) {
                createdAgentId = created.id;
                send({ type: "created", agentId: created.id, name: created.name });
                results.push({
                  type: "tool_result",
                  tool_use_id: call.id,
                  content: `Agent created: "${created.name}" (id ${created.id}). It is now in the user's agent list.`,
                });
              } else {
                results.push({
                  type: "tool_result",
                  tool_use_id: call.id,
                  is_error: true,
                  content: `FAILED — the agent was NOT created. Reason: ${created.error} Tell the user this reason plainly and what they can do about it. Do NOT claim the agent was built.`,
                });
              }
            } else if (call.name === "create_workflow") {
              const input = call.input as WorkflowSpec;
              const created = await createWorkflowFromSpec(user.id, {
                name: input.name ?? "Untitled workflow",
                description: input.description ?? "",
                nodes: Array.isArray(input.nodes) ? input.nodes : [],
                edges: Array.isArray(input.edges) ? input.edges : [],
                projectId: spaceProjectId,
              });
              if (created.ok) {
                createdAgentId = created.id;
                send({ type: "created", agentId: created.id, name: created.name });
                results.push({
                  type: "tool_result",
                  tool_use_id: call.id,
                  content: `Workflow created: "${created.name}" (id ${created.id}). It is now in the user's agent list and opens in the builder.`,
                });
              } else {
                results.push({
                  type: "tool_result",
                  tool_use_id: call.id,
                  is_error: true,
                  content: `FAILED — the workflow was NOT created. Reason: ${created.error} If this is a spec problem, fix the spec and call create_workflow again. Otherwise tell the user the reason plainly. Do NOT claim it was built.`,
                });
              }
            } else if (call.name === "get_agent") {
              const input = call.input as { agent: string };
              const found = await resolveAgentRef(user.id, input.agent ?? "");
              if (!found) {
                results.push({
                  type: "tool_result",
                  tool_use_id: call.id,
                  is_error: true,
                  content: `No agent matches "${input.agent ?? ""}". Use list_my_agents to see the exact names.`,
                });
              } else {
                const graph = parseAgentGraph(found.graph);
                results.push({
                  type: "tool_result",
                  tool_use_id: call.id,
                  content: graph
                    ? `${describeGraph(found.name, graph)}\nDescription: ${found.description || "(none)"}`
                    : `Agent "${found.name}" exists but its saved flow is invalid.`,
                });
              }
            } else if (call.name === "update_agent") {
              const input = call.input as {
                agent: string;
                name?: string;
                description?: string;
                system_prompt?: string;
                workflow?: WorkflowSpec;
              };
              const updated = await updateAgentFromSpec(user.id, input.agent ?? "", {
                name: input.name,
                description: input.description,
                system_prompt: input.system_prompt,
                workflow: input.workflow,
              });
              if (updated.ok) {
                createdAgentId = updated.id;
                send({ type: "created", agentId: updated.id, name: updated.name });
                results.push({
                  type: "tool_result",
                  tool_use_id: call.id,
                  content: `Agent updated: "${updated.name}" (id ${updated.id}). The change is saved.`,
                });
              } else {
                results.push({
                  type: "tool_result",
                  tool_use_id: call.id,
                  is_error: true,
                  content: `FAILED — nothing was changed. Reason: ${updated.error} Tell the user plainly. Do NOT claim the change was made.`,
                });
              }
            } else if (call.name === "run_agent") {
              const input = call.input as { agent: string; input: string };
              const ran = await runAgentOnce({
                userId: user.id,
                ref: input.agent ?? "",
                input: input.input ?? "",
                byokClient,
              });
              if (!ran.ok) {
                results.push({
                  type: "tool_result",
                  tool_use_id: call.id,
                  is_error: true,
                  content: `FAILED — the run did not happen. Reason: ${ran.error} Tell the user plainly.`,
                });
              } else if (ran.result.status === "waiting") {
                if (ran.result.approvalId) {
                  send({
                    type: "approval",
                    approvalId: ran.result.approvalId,
                    agentName: ran.result.agentName,
                    nodeLabel: ran.result.approvalLabel ?? "Human Approval",
                    question: ran.result.approvalQuestion ?? "Approve this step?",
                    previewText: ran.result.output,
                  });
                }
                results.push({
                  type: "tool_result",
                  tool_use_id: call.id,
                  content: `The run of "${ran.result.agentName}" PAUSED at a Human Approval step. An Approve/Reject card is shown to the user right in this chat (the run also waits in their Inbox). Tell the user to decide in the card — the run has NOT finished yet.`,
                });
              } else {
                results.push({
                  type: "tool_result",
                  tool_use_id: call.id,
                  content: `Run finished. Agent: "${ran.result.agentName}". Status: ${ran.result.status}. Credits used by the run: ${ran.result.creditsUsed}. Output:\n${ran.result.output || "(no output)"}${ran.result.error ? `\nError: ${ran.result.error}` : ""}`,
                });
              }
            } else if (call.name === "list_my_agents") {
              const mine = await prisma.agent.findMany({
                where: { userId: user.id },
                select: { name: true, description: true },
                orderBy: { createdAt: "asc" },
                take: 50,
              });
              results.push({
                type: "tool_result",
                tool_use_id: call.id,
                content: mine.length
                  ? mine.map((a) => `- ${a.name}: ${a.description || "(no description)"}`).join("\n")
                  : "The user has no agents yet.",
              });
            } else {
              results.push({ type: "tool_result", tool_use_id: call.id, is_error: true, content: "Unknown tool." });
            }
          }
          messages.push({ role: "user", content: results });
        }

        const finalText = replyText.trim() || "Done — your agent is ready in your list.";
        await prisma.builderMessage.create({
          data: { chatId, role: "assistant", content: finalText, createdAgentId },
        });
        await prisma.builderChat.update({ where: { id: chatId }, data: { updatedAt: new Date() } });
        if (credit) await chargeCredit(credit, chatId);
        settled = true;
        send({ type: "done", chatId });
      } catch (error) {
        console.error("[build-chat] failed", error);
        send({ type: "error", message: describeRunError(error, 40) });
      } finally {
        if (!settled && credit) {
          await refundCredit(credit).catch((e) => console.error("[build-chat] refund failed", e));
        }
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
