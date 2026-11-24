import { getToolCatalogEntry } from "@/lib/tools/catalog";
import { DEFAULT_MODEL } from "./models";
import type {
  AgentGraph,
  AgentNodeData,
  EndNodeData,
  GraphEdge,
  GraphNode,
  NodeKind,
  RouterNodeData,
  StartNodeData,
  ToolNodeData,
} from "./schema";
import { HANDLES } from "./schema";

/** Default settings for a brand-new agent node. */
export function defaultAgentData(overrides: Partial<AgentNodeData> = {}): AgentNodeData {
  return {
    label: "Agent",
    model: DEFAULT_MODEL,
    systemPrompt: "You are a helpful, concise assistant.",
    effort: "medium",
    maxTokens: 16000,
    memory: true,
    showThinking: false,
    maxToolCalls: 8,
    ...overrides,
  };
}

export function defaultToolData(toolId: string, overrides: Partial<ToolNodeData> = {}): ToolNodeData {
  const entry = getToolCatalogEntry(toolId);
  return {
    label: entry?.label ?? "Tool",
    toolId,
    name: entry?.defaultName ?? toolId,
    description: entry?.defaultDescription ?? "",
    config: structuredClone(entry?.defaultConfig ?? {}),
    ...overrides,
  };
}

export function defaultRouterData(overrides: Partial<RouterNodeData> = {}): RouterNodeData {
  return {
    label: "Router",
    mode: "llm",
    model: DEFAULT_MODEL,
    input: "user_message",
    instructions: "",
    routes: [
      { id: "route_a", label: "Route A", description: "", keywords: [] },
      { id: "route_b", label: "Route B", description: "", keywords: [] },
    ],
    ...overrides,
  };
}

export function defaultStartData(overrides: Partial<StartNodeData> = {}): StartNodeData {
  return { label: "Start", welcomeMessage: "", ...overrides };
}

export function defaultEndData(overrides: Partial<EndNodeData> = {}): EndNodeData {
  return { label: "End", ...overrides };
}

/** Build a node of any kind with sensible defaults (used by the palette drop handler). */
export function createNode(
  kind: NodeKind,
  id: string,
  position: { x: number; y: number },
  toolId?: string,
): GraphNode {
  switch (kind) {
    case "start":
      return { id, type: "start", position, data: defaultStartData() };
    case "agent":
      return { id, type: "agent", position, data: defaultAgentData() };
    case "tool":
      return { id, type: "tool", position, data: defaultToolData(toolId ?? "calculator") };
    case "router":
      return { id, type: "router", position, data: defaultRouterData() };
    case "end":
      return { id, type: "end", position, data: defaultEndData() };
  }
}

export function edge(
  source: string,
  target: string,
  sourceHandle: string = HANDLES.out,
  targetHandle: string = HANDLES.in,
): GraphEdge {
  return {
    id: `e-${source}-${sourceHandle}-${target}`,
    source,
    target,
    sourceHandle,
    targetHandle,
  };
}

/** The graph every blank agent starts with: Start → Agent → End. */
export function createDefaultGraph(agentOverrides: Partial<AgentNodeData> = {}): AgentGraph {
  return {
    version: 1,
    settings: { recursionLimit: 40 },
    nodes: [
      { id: "start", type: "start", position: { x: 0, y: 160 }, data: defaultStartData() },
      { id: "agent", type: "agent", position: { x: 280, y: 120 }, data: defaultAgentData(agentOverrides) },
      { id: "end", type: "end", position: { x: 640, y: 160 }, data: defaultEndData() },
    ],
    edges: [edge("start", "agent"), edge("agent", "end")],
  };
}
