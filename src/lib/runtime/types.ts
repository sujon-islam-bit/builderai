import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import type { ResolvedTool } from "@/lib/tools/server";
import type { MemoryStore } from "./memory";

/** Everything the compiled graph's nodes need at run time. */
export interface RuntimeContext {
  anthropic: Anthropic;
  signal: AbortSignal;
  conversationId: string;
  memory: MemoryStore;
  /** Text-only conversation history from the database (memory fallback) */
  history: { role: "user" | "assistant"; content: string }[];
  /** agent node id -> label, for multi-agent hand-off messages */
  agentLabels: Record<string, string>;
  /** Admin panel tool gates: return false to keep a tool out of this run. */
  toolFilter?: (toolId: string) => boolean;
  /** Admin panel cap on tool calls per run (the node's own setting can be lower). */
  maxToolCallsPerRun?: number;
  /** Human approval resume: enter the graph at this node's chosen output
   * instead of at Start (the run state comes from the pause snapshot). */
  resume?: { nodeId: string; handle: string };
  /** Trigger entry: enter the graph at this trigger node (Webhook / Form)
   * instead of at Start. The trigger node itself is not a step — the run's
   * input flows through its output edge, exactly like Start. */
  entryNodeId?: string;
  /** The run owner's user id — integration nodes (Gmail) act through the
   * owner's connected accounts. */
  userId?: string;
}

/** A canvas tool node resolved into something Claude can call. */
export interface AttachedTool {
  nodeId: string;
  tool: ResolvedTool;
}
