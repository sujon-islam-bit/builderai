import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import type { Prisma } from "@/generated/prisma/client";
import { parseAgentGraph, type AgentGraph } from "@/lib/agents/schema";
import { getAdminSettings } from "@/lib/admin/settings";
import { parkApproval } from "@/lib/approvals";
import { chargeCredit, refundCredit, reserveCredit, type CreditReservation } from "@/lib/billing";
import { resolveAgentRef } from "@/lib/build-chat/create";
import { prisma } from "@/lib/prisma";
import { createRunRecorder } from "@/lib/runs/steps";
import type { RunEvent } from "@/lib/runtime/events";
import { runAgentGraph } from "@/lib/runtime/run";

const RUN_TIMEOUT_MS = 5 * 60 * 1000;

export interface RunOnceResult {
  ok: boolean;
  status: "success" | "error" | "stopped" | "waiting";
  output: string;
  creditsUsed: number;
  runId: string;
  agentName: string;
  error?: string;
  /** Status "waiting" only: the parked approval, for the chat's inline card. */
  approvalId?: string;
  approvalLabel?: string;
  approvalQuestion?: string;
}

/**
 * Run one of the user's agents once, from the build chat (the assistant's
 * run_agent tool). Same rules as a workflow run: 1 credit, refunded when
 * nothing was produced, BYOK free, Human Approval parks the run in the
 * Inbox. The run is recorded in Executions with trigger "workflow".
 */
export async function runAgentOnce(opts: {
  userId: string;
  ref: string;
  input: string;
  byokClient: Anthropic | null;
  /** Trigger entry (Webhook / Form runs): enter at this node, and record
   * the run under this trigger name in Executions. */
  entryNodeId?: string;
  trigger?: string;
}): Promise<{ ok: true; result: RunOnceResult } | { ok: false; error: string }> {
  const agent = await resolveAgentRef(opts.userId, opts.ref);
  if (!agent) return { ok: false, error: `No agent matches "${opts.ref}".` };
  if (agent.disabled) return { ok: false, error: "This agent has been disabled by the workspace owner." };
  const graph: AgentGraph | null = parseAgentGraph(agent.graph);
  if (!graph) return { ok: false, error: "This agent's saved flow is invalid. Open it in the builder and save again." };

  const [userRow, adminSettings] = await Promise.all([
    prisma.user.findUnique({ where: { id: opts.userId }, select: { plan: true } }),
    getAdminSettings(),
  ]);
  const plan = userRow?.plan === "pro" ? "pro" : "free";
  const toolFilter = (toolId: string) => {
    const gate = adminSettings.tools[toolId];
    if (!gate) return true;
    if (!gate.enabled) return false;
    return plan === "pro" ? gate.pro : gate.free;
  };

  let credit: CreditReservation | null = null;
  if (!opts.byokClient) {
    const reserved = await reserveCredit(opts.userId);
    if (!reserved.ok) return { ok: false, error: reserved.error };
    credit = reserved.reservation;
  }

  const runRow = await prisma.run.create({
    data: {
      userId: opts.userId,
      agentId: agent.id,
      agentName: agent.name,
      conversationId: null,
      trigger: opts.trigger ?? "workflow",
      status: "running",
      input: opts.input,
      steps: [],
    },
    select: { id: true },
  });
  const runId = runRow.id;
  const startedAtMs = Date.now();
  const recorder = createRunRecorder(startedAtMs);
  let streamedText = "";
  let creditSettled = false;

  const finish = async (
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
    return summary;
  };

  try {
    const run = runAgentGraph({
      userId: opts.userId,
projectId: agent.projectId,
      graph,
      input: opts.input,
      conversationId: `workflow:${runId}`,
      history: [],
      signal: AbortSignal.timeout(RUN_TIMEOUT_MS),
      timeoutMs: RUN_TIMEOUT_MS,
      toolFilter,
      maxToolCallsPerRun: adminSettings.limits.maxToolCallsPerRun,
      ...(opts.entryNodeId ? { entryNodeId: opts.entryNodeId } : {}),
      ...(opts.byokClient ? { anthropic: opts.byokClient } : {}),
    });
    let step = await run.next();
    while (!step.done) {
      const event: RunEvent = step.value;
      if (event.type === "text") streamedText += event.text;
      recorder.add(event);
      step = await run.next();
    }
    const result = step.value;

    if (result.waiting) {
      const approvalId = await parkApproval({
        userId: opts.userId,
        runId,
        agentId: agent.id,
        agentName: agent.name,
        conversationId: null,
        trigger: opts.trigger ?? "workflow",
        waiting: result.waiting,
        graph,
        credit,
        hadReply: streamedText.trim() !== "",
        previewText: streamedText || result.output,
      });
      const summary = recorder.finish();
      await prisma.run.update({
        where: { id: runId },
        data: {
          status: "waiting",
          output: streamedText,
          steps: summary.steps as unknown as Prisma.InputJsonValue,
          inputTokens: summary.inputTokens,
          outputTokens: summary.outputTokens,
          creditsUsed: 0,
        },
      });
      creditSettled = true;
      return {
        ok: true,
        result: {
          ok: false,
          status: "waiting",
          output: streamedText || result.output,
          creditsUsed: 0,
          runId,
          agentName: agent.name,
          approvalId,
          approvalLabel: result.waiting.label,
          approvalQuestion: result.waiting.question,
        },
      };
    }

    const charged = result.ok || streamedText.trim() !== "";
    if (credit) {
      await (charged ? chargeCredit(credit, runId) : refundCredit(credit));
      creditSettled = true;
    }
    const summary = recorder.finish();
    const status = result.ok ? "success" : result.stopped || summary.stopped ? "stopped" : "error";
    await finish({
      status,
      output: result.output,
      error: result.ok || result.stopped ? null : (summary.error ?? "The run failed."),
      creditsUsed: credit && charged ? 1 : 0,
    });
    return {
      ok: true,
      result: {
        ok: result.ok,
        status,
        output: result.output,
        creditsUsed: credit && charged ? 1 : 0,
        runId,
        agentName: agent.name,
        ...(status === "error" ? { error: summary.error ?? "The run failed." } : {}),
      },
    };
  } catch (error) {
    console.error("[build-chat run] failed", error);
    await finish({ status: "error", error: error instanceof Error ? error.message : "Unexpected server error" }).catch(
      () => undefined,
    );
    return { ok: false, error: error instanceof Error ? error.message : "The run failed unexpectedly." };
  } finally {
    if (!creditSettled && credit) {
      await refundCredit(credit).catch((e) => console.error("[build-chat run] refund failed", e));
    }
  }
}
