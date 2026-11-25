"use server";

import { parseAgentGraph, type AgentGraph } from "@/lib/agents/schema";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

/**
 * The split-view assistant's artifacts panel reads the workflow through
 * here — once on open, and again after every assistant turn, so edits the
 * assistant makes show up on the canvas beside the chat.
 */
export async function getWorkflowCanvas(
  agentId: string,
): Promise<{ id: string; name: string; published: boolean; graph: AgentGraph } | null> {
  const user = await requireUser();
  const agent = await prisma.agent.findFirst({
    where: { id: agentId, userId: user.id },
    select: { id: true, name: true, published: true, graph: true },
  });
  if (!agent) return null;
  const graph = parseAgentGraph(agent.graph);
  if (!graph) return null;
  return { id: agent.id, name: agent.name, published: agent.published, graph };
}
