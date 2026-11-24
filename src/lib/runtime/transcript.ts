import type { RunEvent } from "./events";

/** Saved as the assistant message when a run fails (or is stopped) before replying. Billing excludes it. */
export const FAILED_RUN_CONTENT = "(run failed)";
/** Saved as the assistant message when a run succeeds without any reply text (e.g. a route that ends the run). */
export const EMPTY_REPLY_CONTENT = "(no reply)";
/** Notice shown (live and in saved history) when the user stops a run. */
export const STOPPED_MESSAGE = "Stopped.";

/**
 * A rendered assistant turn is a list of "parts": streamed text, tool calls,
 * routing decisions, notices. The same reducer runs in the browser (to render
 * the live stream) and on the server (to persist the turn for history replay).
 */
export type ChatPart =
  | { kind: "agent"; nodeId: string; label: string }
  | { kind: "text"; nodeId: string; text: string }
  | { kind: "thinking"; nodeId: string; text: string }
  | {
      kind: "tool";
      callId: string;
      toolName: string;
      toolNodeId: string | null;
      agentNodeId: string;
      input: unknown;
      output?: unknown;
      status: "running" | "success" | "error" | "stopped";
      durationMs?: number;
      server: boolean;
    }
  | { kind: "route"; nodeId: string; routeLabel: string; reason?: string }
  | { kind: "notice"; level: "info" | "warning"; message: string }
  | { kind: "error"; message: string };

export interface Transcript {
  parts: ChatPart[];
  usage: { inputTokens: number; outputTokens: number };
}

export const emptyTranscript = (): Transcript => ({ parts: [], usage: { inputTokens: 0, outputTokens: 0 } });

/** Pure reducer: returns a new transcript with the event applied. */
export function applyRunEvent(transcript: Transcript, event: RunEvent): Transcript {
  const parts = transcript.parts;
  const last = parts.at(-1);

  switch (event.type) {
    case "node_start": {
      if (event.nodeType !== "agent") return transcript;
      // Add a speaker header only when a *different* agent starts talking.
      const lastAgent = [...parts].reverse().find((p) => p.kind === "agent");
      if (lastAgent?.kind === "agent" && lastAgent.nodeId === event.nodeId) return transcript;
      return { ...transcript, parts: [...parts, { kind: "agent", nodeId: event.nodeId, label: event.label }] };
    }

    case "text":
    case "thinking": {
      if (last && last.kind === event.type && last.nodeId === event.nodeId) {
        return { ...transcript, parts: [...parts.slice(0, -1), { ...last, text: last.text + event.text }] };
      }
      return { ...transcript, parts: [...parts, { kind: event.type, nodeId: event.nodeId, text: event.text }] };
    }

    case "tool_start":
      return {
        ...transcript,
        parts: [
          ...parts,
          {
            kind: "tool",
            callId: event.callId,
            toolName: event.toolName,
            toolNodeId: event.toolNodeId,
            agentNodeId: event.agentNodeId,
            input: event.input,
            status: "running",
            server: event.server,
          },
        ],
      };

    case "tool_end":
      return {
        ...transcript,
        parts: parts.map((p) =>
          p.kind === "tool" && p.callId === event.callId
            ? { ...p, status: event.status, output: event.output, durationMs: event.durationMs }
            : p,
        ),
      };

    case "route":
      return {
        ...transcript,
        parts: [...parts, { kind: "route", nodeId: event.nodeId, routeLabel: event.routeLabel, reason: event.reason }],
      };

    case "notice":
      return { ...transcript, parts: [...parts, { kind: "notice", level: event.level, message: event.message }] };

    case "error":
      return {
        ...transcript,
        // Any tool still marked running when the run fails is shown as failed.
        parts: [
          ...parts.map((p) => (p.kind === "tool" && p.status === "running" ? { ...p, status: "error" as const } : p)),
          { kind: "error", message: event.message },
        ],
      };

    case "stopped":
      return {
        ...transcript,
        // Tools cut off by Stop or the time limit end as "stopped", not failed or still spinning.
        parts: [
          ...parts.map((p) => (p.kind === "tool" && p.status === "running" ? { ...p, status: "stopped" as const } : p)),
          { kind: "notice", level: event.reason === "timeout" ? "warning" : "info", message: event.message },
        ],
      };

    case "usage":
      return {
        ...transcript,
        usage: {
          inputTokens: transcript.usage.inputTokens + event.inputTokens,
          outputTokens: transcript.usage.outputTokens + event.outputTokens,
        },
      };

    default:
      return transcript;
  }
}

/** Parse a transcript stored in the `message.trace` JSON column. */
export function parseTranscript(value: unknown): Transcript {
  if (value && typeof value === "object" && Array.isArray((value as Transcript).parts)) {
    const t = value as Transcript;
    return { parts: t.parts, usage: t.usage ?? { inputTokens: 0, outputTokens: 0 } };
  }
  return emptyTranscript();
}
