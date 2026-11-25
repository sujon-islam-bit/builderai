import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getAgentKnowledgeText } from "@/lib/agents/knowledge";
import { getAgentForUser } from "@/lib/agents/data";
import { agentGraphSchema, parseAgentGraph } from "@/lib/agents/schema";
import { getAdminSettings } from "@/lib/admin/settings";
import { parkApproval } from "@/lib/approvals";
import { chargeCredit, refundCredit, reserveCredit, type CreditReservation } from "@/lib/billing";
import { getByokClient } from "@/lib/byok";
import { prisma } from "@/lib/prisma";
import { createRunRecorder } from "@/lib/runs/steps";
import type { RunEvent } from "@/lib/runtime/events";
import { runAgentGraph } from "@/lib/runtime/run";
import { getCurrentUser } from "@/lib/session";

/**
 * POST /api/agents/:id/workflow-run — run the canvas directly, without a chat
 * (customization item 2, n8n's "Execute workflow"). One input in, one result
 * out; no conversation is created and no history is read. The run is recorded
 * in Executions with trigger "workflow" and spends 1 credit like any other
 * run (BYOK runs are free; a run that produces no answer is refunded).
 */

const RUN_TIMEOUT_MS = 5 * 60 * 1000;
const HEARTBEAT_MS = 15_000;

const runRequestSchema = z.object({
  input: z.string().max(20_000).default(""),
  /** The builder sends its current (possibly unsaved) canvas, like the test chat. */
  graph: agentGraphSchema.optional(),
});

function jsonError(status: number, error: string) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in");

  const { id } = await params;
  const body = runRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return jsonError(400, body.error.issues[0]?.message ?? "Invalid request");

  const agent = await getAgentForUser(user.id, id);
  if (!agent) return jsonError(404, "Agent not found");

  const graph = body.data.graph ?? parseAgentGraph(agent.graph);
  if (!graph) return jsonError(422, "This agent's saved graph is invalid. Open it in the builder and save again.");

  const [userRow, adminSettings] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { plan: true, role: true, suspended: true } }),
    getAdminSettings(),
  ]);
  if (userRow?.suspended) return jsonError(403, "This account is suspended. Contact the workspace owner.");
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

  const byokClient = await getByokClient(user.id);
  let credit: CreditReservation | null = null;
  if (!byokClient) {
    const reserved = await reserveCredit(user.id);
    if (!reserved.ok) return jsonError(402, reserved.error);
    credit = reserved.reservation;
  }
  const runCredit = credit;

  const runRow = await prisma.run.create({
    data: {
      userId: user.id,
      agentId: agent.id,
      agentName: agent.name,
      conversationId: null,
      trigger: "workflow",
      status: "running",
      input: body.data.input,
      steps: [],
    },
    select: { id: true },
  });
  const runId = runRow.id;
  // Memory is keyed per run, so a workflow run never reads or writes chat history.
  const memoryScope = `workflow:${runId}`;
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(RUN_TIMEOUT_MS)]);
  const encoder = new TextEncoder();
  const input = body.data.input;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let creditSettled = false;
      let runFinished = false;
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };
      const send = (event: RunEvent) => write(`data: ${JSON.stringify(event)}\n\n`);
      const heartbeat = setInterval(() => write(": ping\n\n"), HEARTBEAT_MS);

      const startedAtMs = Date.now();
      const recorder = createRunRecorder(startedAtMs);
      let streamedText = "";
      const record = (event: RunEvent) => {
        if (event.type === "text") streamedText += event.text;
        recorder.add(event);
        send(event);
      };

      const finishRun = async (
        data: Omit<Prisma.RunUpdateInput, "steps" | "inputTokens" | "outputTokens" | "finishedAt" | "durationMs">,
      ) => {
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
const knowledgeText = agent.kind === "agent" ? await getAgentKnowledgeText(agent.id) : "";
        const run = runAgentGraph({
    userId: user.id,
projectId: agent.projectId,
          graph,
          input,
          conversationId: memoryScope,
          history: [],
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

        // A Human Approval step paused the run: park it in the Inbox and
        // keep the credit reservation open until the decision finishes it.
        if (result.waiting) {
          await parkApproval({
            userId: user.id,
            runId,
            agentId: agent.id,
            agentName: agent.name,
            conversationId: null,
            trigger: "workflow",
            waiting: result.waiting,
            graph,
            credit: runCredit,
            hadReply: streamedText.trim() !== "",
            previewText: streamedText || result.output,
          });
          const waitSummary = recorder.finish();
          await prisma.run.update({
            where: { id: runId },
            data: {
              status: "waiting",
              output: streamedText,
              steps: waitSummary.steps as unknown as Prisma.InputJsonValue,
              inputTokens: waitSummary.inputTokens,
              outputTokens: waitSummary.outputTokens,
              creditsUsed: 0,
            },
          });
          creditSettled = true;
          runFinished = true;
          send({ type: "workflow_done", runId, ok: false, output: "Paused — this run is waiting for approval in the Inbox.", creditsUsed: 0 });
          return;
        }

        // You pay when you got an answer: a successful run, or one that
        // streamed a reply before stopping. Anything else is refunded.
        const charged = result.ok || streamedText.trim() !== "";
        const summary = recorder.finish();
        if (runCredit) {
          await (charged ? chargeCredit(runCredit, runId) : refundCredit(runCredit));
          creditSettled = true;
        }
        await finishRun({
          status: result.ok ? "success" : result.stopped || summary.stopped ? "stopped" : "error",
          output: result.output,
          error: result.ok || result.stopped ? null : (summary.error ?? "The run failed."),
          creditsUsed: runCredit && charged ? 1 : 0,
        });
        send({ type: "workflow_done", runId, ok: result.ok, output: result.output, creditsUsed: runCredit && charged ? 1 : 0 });
      } catch (error) {
        console.error("[workflow-run] unexpected error", error);
        const message = error instanceof Error ? error.message : "Unexpected server error";
        send({ type: "error", message });
        if (!runFinished) await finishRun({ status: "error", error: message }).catch(() => undefined);
      } finally {
        clearInterval(heartbeat);
        if (!creditSettled && runCredit) {
          await refundCredit(runCredit).catch((refundError) => console.error("[workflow-run] credit refund failed", refundError));
        }
        if (!runFinished) {
          await finishRun({ status: "error", error: "The run ended unexpectedly." }).catch((finishError) =>
            console.error("[workflow-run] could not save the run record", finishError),
          );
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
