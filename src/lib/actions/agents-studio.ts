"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { agentLimitError } from "@/lib/billing";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { TOOL_CATALOG } from "@/lib/tools/catalog";
import { getAgentForUser, graphToJson } from "@/lib/agents/data";
import { defaultAgentData, defaultEndData, defaultStartData, defaultToolData, edge } from "@/lib/agents/defaults";
import { agentGraphSchema, HANDLES, parseAgentGraph, type AgentGraph } from "@/lib/agents/schema";
import { saveAgentGraph, type ActionResult } from "./agents";

/**
 * Standalone Agents (n8n's Agents product): a job-focused agent — name,
 * instructions, model, tools, schedule, knowledge — kept in the same Agent
 * row as workflows, with kind = "agent". The graph underneath is the simple
 * Start → Agent → End shape; the studio edits it through these actions so
 * the canvas editor and the studio never fight over the graph's shape.
 */

const STARTER_INSTRUCTIONS =
  "You are a helpful assistant. Follow the user's instructions, use your tools when they help, and keep answers clear and short.";

function starterGraph(): AgentGraph {
  return agentGraphSchema.parse({
    version: 1,
    nodes: [
      { id: "start", type: "start", position: { x: 0, y: 180 }, data: defaultStartData() },
      {
        id: "agent",
        type: "agent",
        position: { x: 360, y: 180 },
        data: defaultAgentData({ label: "Agent", systemPrompt: STARTER_INSTRUCTIONS }),
      },
      { id: "end", type: "end", position: { x: 720, y: 180 }, data: defaultEndData() },
    ],
    edges: [edge("start", "agent"), edge("agent", "end")],
    settings: { recursionLimit: 50 },
  });
}

/** Create a standalone agent in Personal (null) or a project. */
export async function createStandaloneAgent(projectId?: string | null): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const toggles = await prisma.user.findUnique({ where: { id: user.id }, select: { agentsEnabled: true } });
  if (toggles && !toggles.agentsEnabled) {
    return { ok: false, error: "Agents are turned off. Turn them on in Settings → Agents." };
  }
  const limit = await agentLimitError(user.id);
  if (limit) return { ok: false, error: limit };
  if (projectId) {
    const project = await prisma.project.findFirst({ where: { id: projectId, userId: user.id }, select: { id: true } });
    if (!project) return { ok: false, error: "Project not found" };
  }
  const agent = await prisma.agent.create({
    data: {
      userId: user.id,
      name: "Untitled agent",
      description: "",
      kind: "agent",
      projectId: projectId ?? null,
      graph: graphToJson(starterGraph()),
    },
  });
  revalidatePath("/dashboard/agents");
  return { ok: true, data: { id: agent.id } };
}

export interface StudioAgent {
  id: string;
  name: string;
  description: string;
  favorite: boolean;
  archived: boolean;
  published: boolean;
  projectId: string | null;
  projectName: string | null;
  instructions: string;
  model: string;
  toolIds: string[];
  maxIterations: number;
  knowledge: { id: string; name: string; chars: number; createdAt: string }[];
  schedules: { id: string; input: string; timeOfDay: string; daysOfWeek: number[]; enabled: boolean }[];
  sessionCount: number;
  runCount: number;
  updatedAt: string;
}

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

/** Everything the studio screen needs for one standalone agent. */
export async function getStudioAgent(agentId: string): Promise<ActionResult<StudioAgent>> {
  const user = await requireUser();
  const agent = await getAgentForUser(user.id, agentId);
  if (!agent || agent.kind !== "agent") return fail("Agent not found");
  const graph = parseAgentGraph(agent.graph);
  const agentNode = graph?.nodes.find((n) => n.type === "agent");
  const toolIds = graph
    ? graph.nodes.filter((n) => n.type === "tool").map((n) => (n.data as { toolId: string }).toolId)
    : [];
  const [knowledge, schedules, sessionCount, runCount, project] = await Promise.all([
    prisma.agentKnowledge.findMany({
      where: { agentId },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, content: true, createdAt: true },
    }),
    prisma.agentTrigger.findMany({
      where: { agentId },
      orderBy: { createdAt: "asc" },
      select: { id: true, input: true, timeOfDay: true, daysOfWeek: true, enabled: true },
    }),
    prisma.conversation.count({ where: { agentId } }),
    prisma.run.count({ where: { agentId } }),
    agent.projectId
      ? prisma.project.findFirst({ where: { id: agent.projectId }, select: { name: true } })
      : Promise.resolve(null),
  ]);
  return {
    ok: true,
    data: {
      id: agent.id,
      name: agent.name,
      description: agent.description,
      favorite: agent.favorite,
      archived: agent.archived,
      published: agent.published,
      projectId: agent.projectId,
      projectName: project?.name ?? null,
      instructions: agentNode?.data && "systemPrompt" in agentNode.data ? agentNode.data.systemPrompt : "",
      model: agentNode?.data && "model" in agentNode.data ? agentNode.data.model : "",
      toolIds,
      maxIterations: graph?.settings.recursionLimit ?? 50,
      knowledge: knowledge.map((k) => ({ id: k.id, name: k.name, chars: k.content.length, createdAt: k.createdAt.toISOString() })),
      schedules,
      sessionCount,
      runCount,
      updatedAt: agent.updatedAt.toISOString(),
    },
  };
}

const configSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().max(500).optional(),
  instructions: z.string().max(20_000).optional(),
  model: z.string().min(1).max(80).optional(),
  toolIds: z.array(z.string().min(1).max(60)).max(10).optional(),
  maxIterations: z.number().int().min(5).max(150).optional(),
});

/**
 * Save the Build tab. Name/description live on the row; instructions, model
 * and the tool set are written into the graph's Agent node (tools become
 * tool blocks under it, like the canvas would).
 */
export async function updateStudioConfig(
  agentId: string,
  input: z.infer<typeof configSchema>,
): Promise<ActionResult<{ updatedAt: string }>> {
  const user = await requireUser();
  const parsed = configSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const agent = await getAgentForUser(user.id, agentId);
  if (!agent || agent.kind !== "agent") return fail("Agent not found");
  const data = parsed.data;

  if (data.name !== undefined || data.description !== undefined) {
    await prisma.agent.update({
      where: { id: agentId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
      },
    });
  }

  const touchesGraph =
    data.instructions !== undefined || data.model !== undefined || data.toolIds !== undefined || data.maxIterations !== undefined;
  if (touchesGraph) {
    const graph = parseAgentGraph(agent.graph) ?? starterGraph();
    const agentNode = graph.nodes.find((n) => n.type === "agent");
    if (!agentNode) return fail("This agent's shape is broken — open it in the workflow editor to fix it.");
    if (data.instructions !== undefined && agentNode.data && "systemPrompt" in agentNode.data) {
      agentNode.data.systemPrompt = data.instructions;
    }
    if (data.model !== undefined && agentNode.data && "model" in agentNode.data) {
      agentNode.data.model = data.model;
    }
    if (data.maxIterations !== undefined) {
      graph.settings = { ...graph.settings, recursionLimit: data.maxIterations };
    }
    if (data.toolIds !== undefined) {
      const wanted = data.toolIds.filter((id) => TOOL_CATALOG.some((t) => t.id === id));
      // Drop existing tool blocks + their edges, then attach the wanted set.
      const toolNodeIds = new Set(graph.nodes.filter((n) => n.type === "tool").map((n) => n.id));
      graph.nodes = graph.nodes.filter((n) => n.type !== "tool");
      graph.edges = graph.edges.filter((e) => !toolNodeIds.has(e.source) && !toolNodeIds.has(e.target));
      wanted.forEach((toolId, i) => {
        const nodeId = `tool_${toolId}`;
        graph.nodes.push({
          id: nodeId,
          type: "tool",
          position: { x: 140 + i * 260, y: 440 },
          data: defaultToolData(toolId),
        });
        graph.edges.push(edge(agentNode.id, nodeId, HANDLES.tools, HANDLES.in));
      });
    }
    const saved = await saveAgentGraph(agentId, graph);
    if (!saved.ok) return saved;
    return { ok: true, data: { updatedAt: saved.data.updatedAt } };
  }
  const fresh = await prisma.agent.findUnique({ where: { id: agentId }, select: { updatedAt: true } });
  revalidatePath("/dashboard/agents");
  return { ok: true, data: { updatedAt: fresh?.updatedAt.toISOString() ?? new Date().toISOString() } };
}

const knowledgeSchema = z.object({
  name: z.string().trim().min(1).max(120),
  content: z.string().min(1).max(200_000),
});

/** Add one knowledge file (text already extracted in the browser). */
export async function addAgentKnowledge(
  agentId: string,
  input: z.infer<typeof knowledgeSchema>,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const parsed = knowledgeSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid file");
  const agent = await getAgentForUser(user.id, agentId);
  if (!agent || agent.kind !== "agent") return fail("Agent not found");
  const count = await prisma.agentKnowledge.count({ where: { agentId } });
  if (count >= 20) return fail("An agent can keep at most 20 knowledge files.");
  const row = await prisma.agentKnowledge.create({
    data: { agentId, userId: user.id, name: parsed.data.name, content: parsed.data.content },
  });
  return { ok: true, data: { id: row.id } };
}

export async function deleteAgentKnowledge(agentId: string, knowledgeId: string): Promise<ActionResult<undefined>> {
  const user = await requireUser();
  const agent = await getAgentForUser(user.id, agentId);
  if (!agent || agent.kind !== "agent") return fail("Agent not found");
  await prisma.agentKnowledge.deleteMany({ where: { id: knowledgeId, agentId } });
  return { ok: true, data: undefined };
}

/** The Sessions tab: this agent's past conversations, newest first. */
export async function listAgentSessions(
  agentId: string,
): Promise<{ id: string; title: string; updatedAt: string; messageCount: number }[]> {
  const user = await requireUser();
  const agent = await getAgentForUser(user.id, agentId);
  if (!agent || agent.kind !== "agent") return [];
  const rows = await prisma.conversation.findMany({
    where: { agentId },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: { id: true, title: true, updatedAt: true, _count: { select: { messages: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    updatedAt: r.updatedAt.toISOString(),
    messageCount: r._count.messages,
  }));
}
