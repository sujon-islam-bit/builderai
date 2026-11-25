import "server-only";

import { parseAgentGraph } from "@/lib/agents/schema";
import { runAgentOnce, type RunOnceResult } from "@/lib/build-chat/run";
import { getByokClient } from "@/lib/byok";
import { prisma } from "@/lib/prisma";

export type PublicTriggerResult =
  | { ok: true; result: RunOnceResult }
  | { ok: false; status: number; error: string };

/**
 * Run a workflow from one of its public trigger nodes (Webhook / Form).
 * Triggers only fire on a published, enabled workflow — the same rule the
 * schedule engine applies. The run spends the owner's credit like any other
 * run (their BYOK key makes it free) and is recorded in Executions under
 * the trigger's name.
 */
export async function runPublicTrigger(opts: {
  agentId: string;
  nodeId: string;
  kind: "webhook" | "form";
  input: string;
}): Promise<PublicTriggerResult> {
  const agent = await prisma.agent.findUnique({
    where: { id: opts.agentId },
    select: { id: true, userId: true, graph: true, published: true, disabled: true, archived: true },
  });
  if (!agent || agent.archived) return { ok: false, status: 404, error: "This workflow could not be found." };
  if (!agent.published) {
    return { ok: false, status: 403, error: "This workflow is not published, so its triggers are off." };
  }
  if (agent.disabled) return { ok: false, status: 403, error: "This workflow has been disabled." };

  const graph = parseAgentGraph(agent.graph);
  const node = graph?.nodes.find((n) => n.id === opts.nodeId);
  if (!graph || !node || node.type !== opts.kind) {
    return { ok: false, status: 404, error: "This trigger could not be found." };
  }

  const byokClient = await getByokClient(agent.userId);
  const run = await runAgentOnce({
    userId: agent.userId,
    ref: agent.id,
    input: opts.input,
    byokClient,
    entryNodeId: node.id,
    trigger: opts.kind,
  });
  if (!run.ok) return { ok: false, status: 402, error: run.error };
  return { ok: true, result: run.result };
}
