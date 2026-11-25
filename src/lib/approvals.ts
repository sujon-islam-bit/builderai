import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { parseAgentGraph, type AgentGraph } from "@/lib/agents/schema";
import { getAdminSettings } from "@/lib/admin/settings";
import { chargeCredit, refundCredit, type CreditReservation } from "@/lib/billing";
import { getByokClient } from "@/lib/byok";
import { prisma } from "@/lib/prisma";
import { createRunRecorder, parseRunSteps } from "@/lib/runs/steps";
import type { RunEvent } from "@/lib/runtime/events";
import { runAgentGraph, type RunResult, type RunSnapshot } from "@/lib/runtime/run";
import { applyRunEvent, EMPTY_REPLY_CONTENT, emptyTranscript, FAILED_RUN_CONTENT } from "@/lib/runtime/transcript";

const RUN_TIMEOUT_MS = 5 * 60 * 1000;
const HISTORY_MESSAGES = 40;

export interface ParkApprovalInput {
  userId: string;
  runId: string;
  agentId: string | null;
  agentName: string;
  conversationId: string | null;
  /** builder | assistant | workflow | schedule */
  trigger: string;
  waiting: NonNullable<RunResult["waiting"]>;
  graph: AgentGraph;
  /** The run's still-open credit reservation (null for BYOK runs). */
  credit: CreditReservation | null;
  /** True when the first segment already produced a reply for the user. */
  hadReply: boolean;
  /** What the run produced before pausing (shown in the Inbox). */
  previewText: string;
}

/**
 * Park a paused run in the Inbox: everything needed to resume it later —
 * the graph, the state snapshot and the still-open credit reservation —
 * is stored on the approval row. The caller marks the run "waiting" and
 * does NOT settle the credit.
 */
export async function parkApproval(input: ParkApprovalInput): Promise<string> {
  const row = await prisma.approvalRequest.create({
    data: {
      userId: input.userId,
      runId: input.runId,
      agentId: input.agentId,
      agentName: input.agentName,
      conversationId: input.conversationId,
      trigger: input.trigger,
      nodeId: input.waiting.nodeId,
      nodeLabel: input.waiting.label,
      question: input.waiting.question,
      previewText: input.previewText.slice(0, 4000),
      graph: input.graph as unknown as Prisma.InputJsonValue,
      state: input.waiting.snapshot as unknown as Prisma.InputJsonValue,
      creditUsageId: input.credit?.usageId ?? null,
      creditSource: input.credit?.source ?? null,
      hadReply: input.hadReply,
    },
    select: { id: true },
  });
  return row.id;
}

/**
 * Decide a pending approval and run the continuation to its end (or to the
 * next approval step). The decision is claimed atomically, so a double tap
 * can never resume a run twice. The run row keeps its identity: steps and
 * tokens from both segments are merged, and the credit settles once, at
 * the very end.
 */
export async function resumeApproval(
  userId: string,
  approvalId: string,
  decision: "approved" | "rejected",
): Promise<{ ok: true } | { ok: false; error: string }> {
  const claim = await prisma.approvalRequest.updateMany({
    where: { id: approvalId, userId, status: "pending" },
    data: { status: decision, decidedAt: new Date() },
  });
  if (claim.count === 0) return { ok: false, error: "This approval was already decided, or it no longer exists." };
  const row = await prisma.approvalRequest.findUnique({ where: { id: approvalId } });
  if (!row) return { ok: false, error: "Approval not found." };

  const credit: CreditReservation | null =
    row.creditUsageId && row.creditSource
      ? { usageId: row.creditUsageId, userId, source: row.creditSource as CreditReservation["source"] }
      : null;

  const runRow = await prisma.run.findUnique({ where: { id: row.runId } });
  const graph = parseAgentGraph(row.graph);
  const snapshot = row.state as unknown as RunSnapshot;

  /** Settle the run as failed and give the credit back. */
  const failRun = async (message: string) => {
    if (credit) await refundCredit(credit).catch(() => undefined);
    if (runRow) {
      await prisma.run
        .update({
          where: { id: runRow.id },
          data: { status: "error", error: message, creditsUsed: 0, finishedAt: new Date(), durationMs: Date.now() - runRow.startedAt.getTime() },
        })
        .catch(() => undefined);
    }
  };

  if (!runRow) return { ok: true }; // the run record is gone; the decision stands
  if (!graph || !snapshot) {
    await failRun("This run can no longer be continued (its saved state is missing).");
    return { ok: true };
  }

  const [userRow, adminSettings, agent] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { plan: true, suspended: true } }),
    getAdminSettings(),
    row.agentId ? prisma.agent.findUnique({ where: { id: row.agentId }, select: { disabled: true, projectId: true } }) : null,
  ]);
  if (userRow?.suspended) {
    await failRun("This account is suspended, so the run could not continue.");
    return { ok: true };
  }
  if (agent?.disabled) {
    await failRun("This agent has been disabled by the workspace owner, so the run could not continue.");
    return { ok: true };
  }

  const plan = userRow?.plan === "pro" ? "pro" : "free";
  const toolFilter = (toolId: string) => {
    const gate = adminSettings.tools[toolId];
    if (!gate) return true;
    if (!gate.enabled) return false;
    return plan === "pro" ? gate.pro : gate.free;
  };
  const byokClient = credit ? null : await getByokClient(userId);

  // Chat continuations read the conversation's recent history, like a new turn.
  let history: { role: "user" | "assistant"; content: string }[] = [];
  if (row.conversationId) {
    const previous = await prisma.message.findMany({
      where: { conversationId: row.conversationId },
      orderBy: { createdAt: "desc" },
      take: HISTORY_MESSAGES,
    });
    history = previous.reverse().map((m) => ({ role: m.role, content: m.content }));
  }

  const startedAtMs = Date.now();
  const recorder = createRunRecorder(startedAtMs);
  let transcript = emptyTranscript();
  const record = (event: RunEvent) => {
    transcript = applyRunEvent(transcript, event);
    recorder.add(event);
  };

  let result: RunResult;
  try {
    const run = runAgentGraph({
    userId: userId,
projectId: agent?.projectId ?? null,
      graph,
      input: snapshot.input,
      conversationId: row.conversationId ?? `workflow:${row.runId}`,
      history,
      signal: AbortSignal.timeout(RUN_TIMEOUT_MS),
      timeoutMs: RUN_TIMEOUT_MS,
      toolFilter,
      maxToolCallsPerRun: adminSettings.limits.maxToolCallsPerRun,
      resume: { nodeId: row.nodeId, handle: decision, snapshot },
      ...(byokClient ? { anthropic: byokClient } : {}),
    });
    let step = await run.next();
    while (!step.done) {
      record(step.value);
      step = await run.next();
    }
    result = step.value;
  } catch (error) {
    console.error("[approvals] resume failed", error);
    await failRun(error instanceof Error ? error.message : "The run ended unexpectedly.");
    return { ok: true };
  }

  const summary = recorder.finish();
  const mergedSteps = [...parseRunSteps(runRow.steps), ...summary.steps] as unknown as Prisma.InputJsonValue;
  const tokens = {
    inputTokens: runRow.inputTokens + summary.inputTokens,
    outputTokens: runRow.outputTokens + summary.outputTokens,
  };
  const streamedText = transcript.parts.flatMap((p) => (p.kind === "text" ? [p.text] : [])).join("\n\n");

  // Another approval step later in the flow: park again and keep waiting.
  if (result.waiting) {
    await parkApproval({
      userId,
      runId: row.runId,
      agentId: row.agentId,
      agentName: row.agentName,
      conversationId: row.conversationId,
      trigger: row.trigger,
      waiting: result.waiting,
      graph,
      credit,
      hadReply: row.hadReply || streamedText.trim() !== "",
      previewText: streamedText || result.output,
    });
    await prisma.run.update({
      where: { id: runRow.id },
      data: { status: "waiting", output: streamedText || runRow.output, steps: mergedSteps, ...tokens, creditsUsed: 0 },
    });
    return { ok: true };
  }

  // Final settle: any reply in either segment means the run answered.
  const replyText = result.ok ? result.output : streamedText;
  const content = replyText.trim() ? replyText : result.ok ? EMPTY_REPLY_CONTENT : FAILED_RUN_CONTENT;
  const charged = row.hadReply || content !== FAILED_RUN_CONTENT;

  if (row.conversationId) {
    await prisma.message.create({
      data: {
        conversationId: row.conversationId,
        role: "assistant",
        content,
        trace: transcript as unknown as Prisma.InputJsonValue,
      },
    });
    await prisma.conversation.update({ where: { id: row.conversationId }, data: { updatedAt: new Date() } });
  }
  if (credit) {
    await (charged ? chargeCredit(credit, row.conversationId ?? row.runId) : refundCredit(credit)).catch(() => undefined);
  }
  await prisma.run.update({
    where: { id: runRow.id },
    data: {
      status: result.ok ? "success" : result.stopped || summary.stopped ? "stopped" : "error",
      output: charged ? content : "",
      error: result.ok || result.stopped ? null : (summary.error ?? "The run failed."),
      creditsUsed: credit && charged ? 1 : 0,
      steps: mergedSteps,
      ...tokens,
      finishedAt: new Date(),
      durationMs: Date.now() - runRow.startedAt.getTime(),
    },
  });
  return { ok: true };
}
