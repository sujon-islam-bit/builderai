"use server";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import type { RunRecord } from "@/lib/runs/steps";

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
