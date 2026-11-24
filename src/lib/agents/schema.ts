import { z } from "zod";
import { EFFORT_LEVELS } from "./models";

/**
 * The agent graph is the single source of truth for an agent.
 *
 * It is what React Flow renders on the canvas, what we store as JSON in the
 * `agent.graph` column, and what the runtime compiles into a LangGraph
 * StateGraph on every run. Keeping one Zod schema for all three means the
 * server can always trust (and re-validate) what the client sends.
 */

/** Handle ids used by the custom React Flow nodes. */
export const HANDLES = {
  /** Flow input on every node except Start */
  in: "in",
  /** Flow output on Start and Agent nodes */
  out: "out",
  /** Agent -> Tool attachment handle */
  tools: "tools",
  /** Router fallback branch */
  defaultRoute: "default",
} as const;

const label = z.string().trim().min(1, "Label is required").max(80);
const position = z.object({ x: z.number(), y: z.number() });

export const startNodeDataSchema = z.object({
  label,
  /** Shown in the test chat before the first message */
  welcomeMessage: z.string().max(500).default(""),
});

export const agentNodeDataSchema = z.object({
  label,
  model: z.string().min(1),
  systemPrompt: z.string().max(20_000),
  effort: z.enum(EFFORT_LEVELS),
  maxTokens: z.number().int().min(1024).max(128_000),
  /** Keep conversation history between turns */
  memory: z.boolean(),
  /** Stream a summary of the model's reasoning into the chat */
  showThinking: z.boolean(),
  /** Safety limit: tool calls this agent may make per run */
  maxToolCalls: z.number().int().min(0).max(50),
});

export const toolNodeDataSchema = z.object({
  label,
  /** Key into the tool catalog (src/lib/tools/catalog.ts) */
  toolId: z.string().min(1),
  /** The function name Claude sees. Must be unique per agent. */
  name: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/, "Use letters, numbers, _ or - (max 64 chars)"),
  description: z.string().max(4000),
  config: z.record(z.string(), z.unknown()),
});

export const routeSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,40}$/),
  label: z.string().trim().min(1).max(60),
  /** LLM mode: explains when to pick this route */
  description: z.string().max(1000),
  /** Keyword mode: case-insensitive substrings that select this route */
  keywords: z.array(z.string().max(100)).max(50),
});

export const routerNodeDataSchema = z.object({
  label,
  /** `llm` asks Claude to classify; `keyword` does simple substring matching */
  mode: z.enum(["llm", "keyword"]),
  model: z.string().min(1),
  /** What the router inspects */
  input: z.enum(["user_message", "last_output"]),
  /** Extra guidance for the LLM classifier */
  instructions: z.string().max(4000),
  routes: z.array(routeSchema).min(1).max(8),
});

export const endNodeDataSchema = z.object({ label });

const nodeBase = { id: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/, "Invalid node id"), position };

export const graphNodeSchema = z.discriminatedUnion("type", [
  z.object({ ...nodeBase, type: z.literal("start"), data: startNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("agent"), data: agentNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("tool"), data: toolNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("router"), data: routerNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("end"), data: endNodeDataSchema }),
]);

export const graphEdgeSchema = z.object({
  id: z.string().min(1).max(200),
  source: z.string().min(1),
  target: z.string().min(1),
  sourceHandle: z.string().nullish(),
  targetHandle: z.string().nullish(),
});

export const graphSettingsSchema = z.object({
  /** LangGraph recursion limit: max super-steps per run (stops infinite loops) */
  recursionLimit: z.number().int().min(5).max(150),
});

export const agentGraphSchema = z.object({
  version: z.literal(1),
  nodes: z.array(graphNodeSchema).max(100),
  edges: z.array(graphEdgeSchema).max(400),
  settings: graphSettingsSchema,
});

export type StartNodeData = z.infer<typeof startNodeDataSchema>;
export type AgentNodeData = z.infer<typeof agentNodeDataSchema>;
export type ToolNodeData = z.infer<typeof toolNodeDataSchema>;
export type RouterNodeData = z.infer<typeof routerNodeDataSchema>;
export type RouterRoute = z.infer<typeof routeSchema>;
export type EndNodeData = z.infer<typeof endNodeDataSchema>;
export type GraphNode = z.infer<typeof graphNodeSchema>;
export type GraphEdge = z.infer<typeof graphEdgeSchema>;
export type GraphSettings = z.infer<typeof graphSettingsSchema>;
export type AgentGraph = z.infer<typeof agentGraphSchema>;
export type NodeKind = GraphNode["type"];

export type NodeDataByKind = {
  start: StartNodeData;
  agent: AgentNodeData;
  tool: ToolNodeData;
  router: RouterNodeData;
  end: EndNodeData;
};

/**
 * Parse graph JSON coming from the database. Older or malformed rows fall
 * back to `null` so callers can show an error instead of crashing.
 */
export function parseAgentGraph(value: unknown): AgentGraph | null {
  const result = agentGraphSchema.safeParse(value);
  return result.success ? result.data : null;
}
