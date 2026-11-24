import type { NodeKind } from "@/lib/agents/schema";
import type { RunEvent } from "@/lib/runtime/events";

/**
 * A run's step-by-step record, built from the same RunEvents the chat streams.
 * It is saved on the `run` row (see prisma/schema.prisma) and drawn on the
 * execution page: one step per agent, router or end node, in the order they ran.
 *
 * Pure and client-safe: the run route records with it, the UI only reads the types.
 */

export type RunStatus = "running" | "success" | "error" | "stopped";

export interface RunStepTool {
  callId: string;
  name: string;
  input: unknown;
  output?: unknown;
  status: "running" | "success" | "error" | "stopped";
  durationMs?: number;
  /** Run by Anthropic (built-in web search), not by our server */
  server: boolean;
}

export interface RunStep {
  nodeId: string;
  nodeType: NodeKind;
  label: string;
  status: RunStatus;
  /** Milliseconds after the run started */
  startMs: number;
  durationMs: number | null;
  /** What the agent wrote (empty for routers and end nodes) */
  output: string;
  route?: { label: string; reason?: string };
  tools: RunStepTool[];
  model?: string;
  inputTokens: number;
  outputTokens: number;
  notices: { level: "info" | "warning"; message: string }[];
}

export interface RunRecord {
  steps: RunStep[];
  /** Notices that don't belong to one step */
  notices: { level: "info" | "warning"; message: string }[];
  error: string | null;
  stopped: "user" | "timeout" | null;
  inputTokens: number;
  outputTokens: number;
}

/** Tool inputs/outputs can be huge (web pages, API bodies). Keep run rows small. */
const MAX_JSON_CHARS = 20_000;
const MAX_TEXT_CHARS = 50_000;

export function capValue(value: unknown, max = MAX_JSON_CHARS): unknown {
  if (value === undefined) return undefined;
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (text === undefined || text.length <= max) return value;
  return { truncated: true, preview: text.slice(0, max) };
}

function capText(text: string) {
  return text.length > MAX_TEXT_CHARS ? `${text.slice(0, MAX_TEXT_CHARS)}\n…(truncated)` :
    text;
}
/** Collects RunEvents into a RunRecord. Call `add` for every event, then `finish`. */
export function createRunRecorder(startedAt = Date.now(), now: () => number = Date.now) {
  const steps: RunStep[] = [];
  const notices: RunRecord["notices"] = [];
  let error: string | null = null;
  let stopped: RunRecord["stopped"] = null;
  let inputTokens = 0;
  let outputTokens = 0;
  // The most recent step for a node: text, tools and usage attach to it.
  const latest = new Map<string, RunStep>();

  const elapsed = () => now() - startedAt;
  const endStep = (step: RunStep, status: RunStatus) => {
    step.status = status;
    step.durationMs = elapsed() - step.startMs;
  };

  function add(event: RunEvent) {
    switch (event.type) {
      case "node_start": {
        // An agent's tool loop re-enters the same node: keep it as one step.
        const last = steps.at(-1);
        if (last && last.nodeId === event.nodeId) {
          last.status = "running";
          return;
        }
        const step: RunStep = {
          nodeId: event.nodeId,
          nodeType: event.nodeType,
          label: event.label,
          status: "running",
          startMs: elapsed(),
          durationMs: null,
          output: "",
          tools: [],
          inputTokens: 0,
          outputTokens: 0,
          notices: [],
        };
        latest.set(event.nodeId, step);
        steps.push(step);
        return;
      }
      case "node_end": {
        const step = latest.get(event.nodeId);
        if (step) endStep(step, "success");
        return;
      }
      case "text": {
        const step = latest.get(event.nodeId);
        if (step) step.output += event.text;
        return;
      }
      case "tool_start": {
        latest.get(event.agentNodeId)?.tools.push({
          callId: event.callId,
          name: event.toolName,
          input: capValue(event.input),
          status: "running",
          server: event.server,
        });
        return;
      }
      case "tool_end": {
        for (const step of steps) {
          const tool = step.tools.find((t) => t.callId === event.callId);
          if (!tool) continue;
          tool.status = event.status;
          tool.output = capValue(event.output);
          tool.durationMs = event.durationMs;
          return;
        }
        return;
      }
      case "route": {
        const step = latest.get(event.nodeId);
        if (step) step.route = { label: event.routeLabel, reason: event.reason };
        return;
      }
      case "usage": {
        inputTokens += event.inputTokens;
        outputTokens += event.outputTokens;
        const step = latest.get(event.nodeId);
        if (step) {
          step.inputTokens += event.inputTokens;
          step.outputTokens += event.outputTokens;
          step.model = event.model;
        }
        return;
      }
      case "notice": {
        const notice = { level: event.level, message: event.message };
        const step = event.nodeId ? latest.get(event.nodeId) : undefined;
        (step ? step.notices : notices).push(notice);
        return;
      }
      case "error": {
        error = event.message;
        for (const step of steps) if (step.status === "running") endStep(step, "error");
        return;
      }
      case "stopped": {
        stopped = event.reason;
        for (const step of steps) {
          if (step.status === "running") endStep(step, "stopped");
          for (const tool of step.tools) if (tool.status === "running") tool.status =
            "stopped";
        }
        return;
      }
      default:
        return;
    }
  }
  function finish(): RunRecord {
    // Anything still marked running when the run ends didn't get to finish.
    for (const step of steps) {
      if (step.status === "running") endStep(step, error ? "error" : stopped ? "stopped" : "success");
      step.output = capText(step.output);
    }
    return { steps, notices, error, stopped, inputTokens, outputTokens };
  }

  return { add, finish };
}

/** Reads `run.steps` back from the database (JSON), tolerating older or partial rows. */
export function parseRunSteps(value: unknown): RunStep[] {
  return Array.isArray(value) ? (value as RunStep[]) : [];
}
