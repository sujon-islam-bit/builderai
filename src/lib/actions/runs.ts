"use server";

import { revalidatePath } from "next/cache";
import { runAgentOnce } from "@/lib/build-chat/run";
import { getByokClient } from "@/lib/byok";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import type { RunRecord } from "@/lib/runs/steps";

export type RunActionResult = { ok: true } | { ok: false; error: string };

/** Delete one execution (the n8n executions views' Delete action). */
export async function deleteRun(runId: string): Promise<RunActionResult> {
  const user = await requireUser();
  const { count } = await prisma.run.deleteMany({ where: { id: runId, userId: user.id } });
  if (count === 0) return { ok: false, error: "Execution not found" };
  revalidatePath("/executions");
  return { ok: true };
}

/**
 * Retry an execution with the workflow's current version (n8n's row action).
 * Only workflow runs carry a standalone input; chat/assistant runs are
 * retried from their chat instead.
 */
export async function retryRun(runId: string): Promise<RunActionResult & { newRunId?: string }> {
  const user = await requireUser();
  const run = await prisma.run.findFirst({ where: { id: runId, userId: user.id } });
  if (!run) return { ok: false, error: "Execution not found" };
  if (!run.agentId) return { ok: false, error: "The workflow was deleted, so this run can't be retried." };
  if (run.trigger !== "workflow") {
    return { ok: false, error: "Only workflow runs can be retried here — chat runs retry from their chat." };
  }
  const byokClient = await getByokClient(user.id);
  const result = await runAgentOnce({ userId: user.id, ref: run.agentId, input: run.input, byokClient });
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath("/executions");
  return { ok: true, newRunId: result.result.runId };
}

export interface LatestRunInfo {
  status: string;
  startedAt: string;
  steps: { nodeId: string; label: string; status: string; output: string }[];
}

/** The agent's most recent run, for the node settings panel's OUTPUT pane. */
export async function getLatestRunForAgent(agentId: string): Promise<LatestRunInfo | null> {
  const user = await requireUser();
  const run = await prisma.run.findFirst({
    where: { userId: user.id, agentId },
    orderBy: { startedAt: "desc" },
    select: { status: true, startedAt: true, steps: true },
  });
  if (!run) return null;
  const record = run.steps as unknown as RunRecord | null;
  return {
    status: run.status,
    startedAt: run.startedAt.toISOString(),
    steps: (record?.steps ?? []).map((s) => ({ nodeId: s.nodeId, label: s.label, status: s.status, output: s.output ?? "" })),
  };
}
