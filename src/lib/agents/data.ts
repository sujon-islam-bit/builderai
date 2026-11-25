import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { AgentGraph } from "./schema";
import { parseAgentGraph } from "./schema";
import { validateGraph } from "./validate";

/** Prisma's Json input type doesn't know our graph shape; it is plain JSON. */
export function graphToJson(graph: AgentGraph): Prisma.InputJsonValue {
  return graph as unknown as Prisma.InputJsonValue;
}

export interface AgentSummary {
  id: string;
  name: string;
  description: string;
  templateId: string | null;
  createdAt: string;
  updatedAt: string;
  agentCount: number;
  toolCount: number;
  toolIds: string[];
  hasRouter: boolean;
  conversationCount: number;
  /** Distinct node kinds in canvas order, for the workflow card icon row. */
  nodeKinds: string[];
  favorite: boolean;
  archived: boolean;
  /** "workflow" (canvas) or "agent" (standalone Agents studio). */
  kind: string;
  /** Owning project id; null = Personal space. */
  projectId: string | null;
  published: boolean;
}

/** All agents owned by a user, newest first, with a few stats for the dashboard cards. */
/**
 * The user's workflows. `scope` picks the space: undefined = every space,
 * null = Personal only, a project id = that project only.
 */
export async function listAgentsForUser(
  userId: string,
  scope?: string | null,
  kind?: "workflow" | "agent",
): Promise<AgentSummary[]> {
  const agents = await prisma.agent.findMany({
    where: { userId, ...(scope !== undefined ? { projectId: scope } : {}), ...(kind ? { kind } : {}) },
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { conversations: true } } },
  });

  return agents.map((agent) => {
    const graph = parseAgentGraph(agent.graph);
    const nodes = graph?.nodes ?? [];
    const toolIds = [...new Set(nodes.flatMap((n) => (n.type === "tool" ? [n.data.toolId] : [])))];
    return {
      id: agent.id,
      name: agent.name,
      description: agent.description,
      templateId: agent.templateId,
      createdAt: agent.createdAt.toISOString(),
      updatedAt: agent.updatedAt.toISOString(),
      agentCount: nodes.filter((n) => n.type === "agent").length,
      toolCount: nodes.filter((n) => n.type === "tool").length,
      toolIds,
      hasRouter: nodes.some((n) => n.type === "router"),
      conversationCount: agent._count.conversations,
      nodeKinds: [...new Set(nodes.map((n) => n.type))],
      favorite: agent.favorite,
      archived: agent.archived,
      kind: agent.kind,
      projectId: agent.projectId,
      published: agent.published,
    };
  });
}

/** One agent, only if it belongs to the user. */
export async function getAgentForUser(userId: string, agentId: string) {
  return prisma.agent.findFirst({ where: { id: agentId, userId } });
}

export interface AgentChoice {
  id: string;
  name: string;
  graph: AgentGraph;
  /** False while the saved graph has errors that block a run (e.g. a half-wired canvas). */
  ready: boolean;
}

/** The user's agents the Assistant can talk to (saved graph is valid JSON), newest first. */
export async function listAgentChoices(userId: string): Promise<AgentChoice[]> {
  const rows = await prisma.agent.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true, graph: true },
  });
  return rows.flatMap((row) => {
    const graph = parseAgentGraph(row.graph);
    if (!graph) return [];
    const ready = !validateGraph(graph).some((issue) => issue.level === "error");
    return [{ id: row.id, name: row.name, graph, ready }];
  });
}
