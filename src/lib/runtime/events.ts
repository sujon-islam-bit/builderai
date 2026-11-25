import type { NodeKind } from "@/lib/agents/schema";

/**
 * Events streamed from the server to the test chat over Server-Sent Events.
 * Each SSE message is `data: <JSON RunEvent>\n\n`.
 *
 * This file is shared by the server (which emits) and the client (which renders).
 */
export type RunEvent =
  | { type: "run_start"; conversationId: string }
  | { type: "node_start"; nodeId: string; nodeType: NodeKind; label: string }
  | { type: "node_end"; nodeId: string }
  /** A streamed text token from an agent */
  | { type: "text"; nodeId: string; text: string }
  /** A streamed piece of the model's (summarized) reasoning */
  | { type: "thinking"; nodeId: string; text: string }
  | {
      type: "tool_start";
      callId: string;
      agentNodeId: string;
      /** The canvas tool node, so the builder can highlight it */
      toolNodeId: string | null;
      toolName: string;
      input: unknown;
      /** true for tools Anthropic runs server-side (built-in web search) */
      server: boolean;
    }
  | { type: "tool_end"; callId: string; status: "success" | "error"; output: unknown; durationMs: number }
  | { type: "route"; nodeId: string; routeId: string; routeLabel: string; reason?: string }
  | { type: "notice"; level: "info" | "warning"; message: string; nodeId?: string }
  | { type: "usage"; nodeId: string; model: string; inputTokens: number; outputTokens: number }
  | { type: "error"; message: string }
  /** The run ended early: the user pressed Stop (or disconnected), or it hit the time limit. Not an error. */
  | { type: "stopped"; reason: "user" | "timeout"; message: string }
  | { type: "done"; output: string; conversationId: string; messageId?: string }
  /** Final event of a workflow run (canvas Run button): no chat, just the result. */
  | { type: "workflow_done"; runId: string; ok: boolean; output: string; creditsUsed: number }
  /** The run paused at a Human Approval step and now waits in the Inbox. */
  | { type: "approval_required"; nodeId: string; label: string; question: string };

export type RunEventType = RunEvent["type"];
