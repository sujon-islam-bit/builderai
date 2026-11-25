import "server-only";

import { graphToJson } from "@/lib/agents/data";
import { createNode, defaultAgentData, edge } from "@/lib/agents/defaults";
import { HANDLES, type AgentGraph } from "@/lib/agents/schema";
import { validateGraph } from "@/lib/agents/validate";
import { agentLimitError } from "@/lib/billing";
import { prisma } from "@/lib/prisma";
import { TOOL_CATALOG } from "@/lib/tools/catalog";

export interface CreateAgentSpec {
  name: string;
  description: string;
  systemPrompt: string;
  tools: string[];
  welcomeMessage?: string;
}

/**
 * Turn the build assistant's spec into a real agent: Start → Agent → End
 * with the chosen tools attached to the agent (the same shape the builder's
 * own templates produce). Respects the plan's agent limit.
 */
export async function createAgentFromSpec(
  userId: string,
  spec: CreateAgentSpec,
): Promise<{ ok: true; id: string; name: string } | { ok: false; error: string }> {
  const limit = await agentLimitError(userId);
  if (limit) return { ok: false, error: limit };

  const name = spec.name.trim().slice(0, 80) || "Untitled agent";
  const description = spec.description.trim().slice(0, 300);
  const toolIds = [...new Set(spec.tools)].filter((id) => TOOL_CATALOG.some((t) => t.id === id)).slice(0, 5);

  const nodes: AgentGraph["nodes"] = [
    {
      id: "start",
      type: "start",
      position: { x: 0, y: 160 },
      data: { label: "Start", welcomeMessage: (spec.welcomeMessage ?? "").slice(0, 500) },
    },
    {
      id: "agent",
      type: "agent",
      position: { x: 280, y: 120 },
      data: defaultAgentData({ label: name, systemPrompt: spec.systemPrompt.slice(0, 20_000) }),
    },
    { id: "end", type: "end", position: { x: 640, y: 160 }, data: { label: "End" } },
  ];
  const edges: AgentGraph["edges"] = [edge("start", "agent"), edge("agent", "end")];

  toolIds.forEach((toolId, i) => {
    const id = `tool-${toolId}`;
    nodes.push(createNode("tool", id, { x: 200 + i * 180, y: 360 }, toolId));
    edges.push(edge("agent", id, HANDLES.tools, HANDLES.in));
  });

  const graph: AgentGraph = { version: 1, settings: { recursionLimit: 40 }, nodes, edges };
  const errors = validateGraph(graph).filter((i) => i.level === "error");
  if (errors.length > 0) return { ok: false, error: errors.map((e) => e.message).join(" ") };

  const agent = await prisma.agent.create({
    data: { userId, name, description, graph: graphToJson(graph) },
    select: { id: true, name: true },
  });
  return { ok: true, id: agent.id, name: agent.name };
}
