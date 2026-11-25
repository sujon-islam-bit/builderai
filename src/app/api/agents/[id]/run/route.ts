import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getAgentKnowledgeText } from "@/lib/agents/knowledge";
import { getAgentForUser } from "@/lib/agents/data";
import { agentGraphSchema, parseAgentGraph } from "@/lib/agents/schema";
import { prisma } from "@/lib/prisma";
import type { RunEvent } from "@/lib/runtime/events";
import { runAgentGraph } from "@/lib/runtime/run";
import { applyRunEvent, EMPTY_REPLY_CONTENT, emptyTranscript, FAILED_RUN_CONTENT } from "@/lib/runtime/transcript";
import { parkApproval } from "@/lib/approvals";
import { chargeCredit, refundCredit, reserveCredit, type CreditReservation } from "@/lib/billing";
import { getByokClient } from "@/lib/byok";
import { createRunRecorder } from "@/lib/runs/steps";
import { getCurrentUser } from "@/lib/session";
import { getAdminSettings } from "@/lib/admin/settings";

/** Hard ceiling for a single run, on top of the graph's recursion limit. */
const RUN_TIMEOUT_MS = 5 * 60 * 1000;
const HEARTBEAT_MS = 15_000;
const HISTORY_MESSAGES = 40;
/** Simple abuse guard: every run spends the server's Anthropic credits. */
const MAX_CONCURRENT_RUNS_PER_USER = 3;

// Per-process counter (use Redis or similar when running several instances).
const globalForRuns = globalThis as unknown as { builderAiActiveRuns?: Map<string, number> };
const activeRuns = (globalForRuns.builderAiActiveRuns ??= new Map<string, number>());

/** Check and take a run slot in one synchronous step, so parallel requests can't all slip
past the limit. */
function reserveRunSlot(userId: string): boolean {
  const active = activeRuns.get(userId) ?? 0;
  if (active >= MAX_CONCURRENT_RUNS_PER_USER) return false;
  activeRuns.set(userId, active + 1);
  return true;
}

function releaseRunSlot(userId: string) {
  const remaining = (activeRuns.get(userId) ?? 1) - 1;
  if (remaining > 0) activeRuns.set(userId, remaining);
  else activeRuns.delete(userId);
}

const runRequestSchema = z.object({
  message: z.string().trim().min(1, "Message is required").max(20_000),
  conversationId: z.string().min(1).nullish(),
  /** The builder sends its current (possibly unsaved) canvas so you can test edits
  immediately. */
  graph: agentGraphSchema.optional(),
  /** Where the run was started, recorded on the run for Executions and Insights. */
  source: z.enum(["builder", "assistant"]).optional(),
});

function jsonError(status: number, error: string) {
  return Response.json({ error }, { status });
}

/**
 * POST /api/agents/:id/run — run an agent and stream RunEvents as Server-Sent Events.
 *
 * All AI execution happens here on the server; the browser only ever sees
 * the event stream, never the Anthropic API key.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in");

  // Reserve the slot before any other await. Every early return below releases it
  // (see `finally`); once the stream starts, the stream releases it when the run ends.
  // The same goes for the credit taken further down.
  if (!reserveRunSlot(user.id)) {
    return jsonError(429, "Too many runs in progress. Wait for one to finish and try again.");
  }
  let handedToStream = false;
  let credit: CreditReservation | null = null;

  try {
    const { id } = await params;
    const body = runRequestSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return jsonError(400, body.error.issues[0]?.message ?? "Invalid request");

    const agent = await getAgentForUser(user.id, id);
    if (!agent) return jsonError(404, "Agent not found");

    const graph = body.data.graph ?? parseAgentGraph(agent.graph);
    if (!graph) return jsonError(422, "This agent's saved graph is invalid. Open it in the builder and save again.");

    // Admin panel enforcement: suspension, maintenance, disabled agents,
    // the per-minute run limit and the tool gates.
    const [userRow, adminSettings] = await Promise.all([
      prisma.user.findUnique({ where: { id: user.id }, select: { plan: true, role: true, suspended: true, agentsEnabled: true } }),
      getAdminSettings(),
    ]);
    if (userRow?.suspended) return jsonError(403, "This account is suspended. Contact the workspace owner.");
    // Settings → Agents toggle: standalone agents cannot run while off.
    if (agent.kind === "agent" && userRow && !userRow.agentsEnabled) {
      return jsonError(403, "Agents are turned off. Turn them on in Settings → Agents.");
    }
    const isStaff = userRow?.role === "owner" || userRow?.role === "support";
    if (adminSettings.maintenanceMode && !isStaff) {
      return jsonError(503, "BuilderAI is paused for maintenance. Try again soon.");
    }
    if (agent.disabled) return jsonError(403, "This agent has been disabled by the workspace owner.");
    const recentRuns = await prisma.run.count({
      where: { userId: user.id, startedAt: { gte: new Date(Date.now() - 60_000) } },
    });
    if (recentRuns >= adminSettings.limits.runsPerMinute) {
      return jsonError(429, "Too many runs this minute. Wait a few seconds and try again.");
    }
    const plan = userRow?.plan === "pro" ? "pro" : "free";
    const toolFilter = (toolId: string) => {
      const gate = adminSettings.tools[toolId];
      if (!gate) return true;
      if (!gate.enabled) return false;
      return plan === "pro" ? gate.pro : gate.free;
    };

    // BYOK: when the user runs on their own API key, the run is theirs —
    // no credit is taken at all (their provider bill, not ours).
    const byokClient = await getByokClient(user.id);

    // Take one credit before anything is written. It is given back if Claude never answers.
    if (!byokClient) {
      const reserved = await reserveCredit(user.id);
      if (!reserved.ok) return jsonError(402, reserved.error);
      credit = reserved.reservation;
    }
    const runCredit = credit;

    // Find or create the conversation, then load its recent text history.
    let conversation = body.data.conversationId
      ? await prisma.conversation.findFirst({ where: { id: body.data.conversationId, agentId: agent.id, userId: user.id } })
      : null;
    conversation ??= await prisma.conversation.create({
      data: { agentId: agent.id, userId: user.id, title: body.data.message.slice(0, 80) },
    });

    const previous = await prisma.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "desc" },
      take: HISTORY_MESSAGES,
    });
    const history = previous.reverse().map((m) => ({ role: m.role, content: m.content }));

    // Save the user's message and open the run record (Executions) side by side.
    const [, runRow] = await Promise.all([
      prisma.message.create({
        data: { conversationId: conversation.id, role: "user", content: body.data.message },
      }),
      prisma.run.create({
        data: {
          userId: user.id,
          agentId: agent.id,
          agentName: agent.name,
          conversationId: conversation.id,
          trigger: body.data.source ?? "assistant",
          status: "running",
          input: body.data.message,
          steps: [],
        },
        select: { id: true, startedAt: true },
      }),
    ]);
    const runId = runRow.id;

    const conversationId = conversation.id;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(RUN_TIMEOUT_MS)]);
    const encoder = new TextEncoder();
    const userId = user.id;

    // From here on the stream owns the slot and the credit (its `start` runs immediately
    // and always settles both).
    handedToStream = true;
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        let creditSettled = false;
        const write = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            closed = true; // client went away
          }
        };
        const send = (event: RunEvent) => write(`data: ${JSON.stringify(event)}\n\n`);
        // SSE comment lines keep proxies from closing an idle connection during long tool calls.
        const heartbeat = setInterval(() => write(": ping\n\n"), HEARTBEAT_MS);

        let transcript = emptyTranscript();
        // The same events also build the run's step-by-step record for Executions.
        const startedAtMs = Date.now();
        const recorder = createRunRecorder(startedAtMs);
        const record = (event: RunEvent) => {
          transcript = applyRunEvent(transcript, event);
          recorder.add(event);
          send(event);
        };

        let runFinished = false;
        const finishRun = async (data: Omit<Prisma.RunUpdateInput, "steps" | "inputTokens" | "outputTokens" | "finishedAt" | "durationMs">) => {
          const summary = recorder.finish();
          await prisma.run.update({
            where: { id: runId },
            data: {
              ...data,
              steps: summary.steps as unknown as Prisma.InputJsonValue,
              inputTokens: summary.inputTokens,
              outputTokens: summary.outputTokens,
              finishedAt: new Date(),
              durationMs: Date.now() - startedAtMs,
            },
          });
          runFinished = true;
        };

        try {
          send({ type: "run_start", conversationId });

const knowledgeText = agent.kind === "agent" ? await getAgentKnowledgeText(agent.id) : "";
          const run = runAgentGraph({
    userId: user.id,
projectId: agent.projectId,
            graph,
            input: body.data.message,
            conversationId,
            history,
            signal,
            timeoutMs: RUN_TIMEOUT_MS,
            toolFilter,
            maxToolCallsPerRun: adminSettings.limits.maxToolCallsPerRun,
            ...(knowledgeText ? { knowledgeText } : {}),
            ...(byokClient ? { anthropic: byokClient } : {}),
          });
          let step = await run.next();
          while (!step.done) {
            record(step.value);
            step = await run.next();
          }
          const result = step.value;

          // A Human Approval step paused the run: save any partial reply,
          // park the run in the Inbox and keep the credit reservation open —
          // it settles when the decision finishes the run.
          if (result.waiting) {
            const partialText = transcript.parts.flatMap((p) => (p.kind === "text" ? [p.text] : [])).join("\n\n");
            const hadReply = partialText.trim() !== "";
            if (hadReply) {
              await prisma.message.create({
                data: {
                  conversationId,
                  role: "assistant",
                  content: partialText,
                  trace: transcript as unknown as Prisma.InputJsonValue,
                },
              });
            }
            await parkApproval({
              userId,
              runId,
              agentId: agent.id,
              agentName: agent.name,
              conversationId,
              trigger: body.data.source ?? "assistant",
              waiting: result.waiting,
              graph,
              credit: runCredit,
              hadReply,
              previewText: partialText || result.output,
            });
            const waitSummary = recorder.finish();
            await prisma.run.update({
              where: { id: runId },
              data: {
                status: "waiting",
                output: partialText,
                steps: waitSummary.steps as unknown as Prisma.InputJsonValue,
                inputTokens: waitSummary.inputTokens,
                outputTokens: waitSummary.outputTokens,
                creditsUsed: 0,
              },
            });
            await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
            creditSettled = true;
            runFinished = true;
            send({
              type: "done",
              output: partialText || "This run is waiting for your approval — use the card below, or decide later from the Inbox.",
              conversationId,
            });
            return;
          }

          // Persist the assistant turn (text for memory fallback, transcript for UI replay).
          // A successful run's reply is the last agent's answer; a failed or stopped run keeps
          // whatever text was streamed. Never save an empty reply: it would break the history
          // the next turns are rebuilt from.
          const streamedText = transcript.parts.flatMap((p) => (p.kind === "text" ? [p.text] : [])).join("\n\n");
          const replyText = result.ok ? result.output : streamedText;
          const content = replyText.trim() ? replyText : result.ok ? EMPTY_REPLY_CONTENT : FAILED_RUN_CONTENT;
          const saved = await prisma.message.create({
            data: {
              conversationId,
              role: "assistant",
              content,
              trace: transcript as unknown as Prisma.InputJsonValue,
            },
          });
          // A run that failed before Claude answered is free: its credit goes back.
          const charged = content !== FAILED_RUN_CONTENT;
          const summary = recorder.finish();
          await Promise.all([
            prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } }),
            runCredit ? (charged ? chargeCredit(runCredit, conversationId) : refundCredit(runCredit)) : Promise.resolve(),
            finishRun({
              status: result.ok ? "success" : result.stopped || summary.stopped ? "stopped" : "error",
              output: charged ? content : "",
              error: result.ok || result.stopped ? null : (summary.error ?? "The run failed."),
              creditsUsed: runCredit && charged ? 1 : 0,
            }),
          ]);
          creditSettled = true;
          send({ type: "done", output: content, conversationId, messageId: saved.id });
        } catch (error) {
          console.error("[run] unexpected error", error);
          const message = error instanceof Error ? error.message : "Unexpected server error";
          send({ type: "error", message });
          if (!runFinished) await finishRun({ status: "error", error: message }).catch(() => undefined);
        } finally {
          clearInterval(heartbeat);
          // The reply never got saved (unexpected error): don't charge for it.
          if (!creditSettled && runCredit) await refundCredit(runCredit).catch((error) => console.error("[run] credit refund failed", error));
          if (!runFinished) {
            await finishRun({ status: "error", error: "The run ended unexpectedly." }).catch((error) => console.error("[run] could not save the run record", error));
          }
          releaseRunSlot(userId);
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
  } finally {
    if (!handedToStream) {
      releaseRunSlot(user.id);
      // Something failed after the credit was taken but before the run started.
      if (credit) await refundCredit(credit).catch((error) => console.error("[run] credit refund failed", error));
    }
  }
}
