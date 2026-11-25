import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import { GraphRecursionError } from "@langchain/langgraph";
import type { AgentGraph } from "@/lib/agents/schema";
import { validateGraph } from "@/lib/agents/validate";
import { describeRunError } from "./anthropic";
import { getAiClient } from "./provider";
import { compileAgentGraph } from "./compile";
import type { RunEvent } from "./events";
import { memoryStore, type MemoryStore } from "./memory";
import type { RunStateType } from "./state";
import { STOPPED_MESSAGE } from "./transcript";
import type { RuntimeContext } from "./types";

export interface RunOptions {
  graph: AgentGraph;
  input: string;
  conversationId: string;
  /** Text history of this conversation from the database */
  history: RuntimeContext["history"];
  /** Aborted when the user stops the run, disconnects, or the run times out (AbortSignal.timeout) */
  signal: AbortSignal;
  /** The run's time limit, only used to word the "timed out" notice */
  timeoutMs?: number;
  /** Injectable for tests */
  memory?: MemoryStore;
  anthropic?: Anthropic;
  /** Admin panel tool gates (see RuntimeContext). */
  toolFilter?: (toolId: string) => boolean;
  /** Admin panel cap on tool calls per run. */
  maxToolCallsPerRun?: number;
}

export interface RunResult {
  ok: boolean;
  output: string;
  /** The run ended early because it was stopped or timed out (`ok` is false) */
  stopped?: boolean;
}

/** Stop vs. time limit: `AbortSignal.timeout()` aborts with a DOMException named "TimeoutError". */
function stoppedEvent(signal: AbortSignal, timeoutMs?: number): RunEvent {
  const timedOut = (signal.reason as { name?: unknown } | undefined)?.name === "TimeoutError";
  if (!timedOut) return { type: "stopped", reason: "user", message: STOPPED_MESSAGE };
  const minutes = timeoutMs ? Math.round(timeoutMs / 60_000) : 0;
  const limit = minutes > 0 ? ` after ${minutes} minute${minutes === 1 ? "" : "s"}` : "";
  return { type: "stopped", reason: "timeout", message: `Timed out${limit}. Try a shorter task, or lower the agent's effort.` };
}

/**
 * Run an agent graph and yield RunEvents as they happen.
 *
 * 1. Validate the canvas JSON.
 * 2. Compile it into a LangGraph StateGraph.
 * 3. Stream the graph with `streamMode: ["custom", "values"]`:
 * - "custom" chunks are the RunEvents our nodes emit via `config.writer`
 * - "values" chunks are full state snapshots (we keep the last one)
 * 4. On success, persist each memory-enabled agent's thread.
 */
export async function* runAgentGraph(options: RunOptions): AsyncGenerator<RunEvent, RunResult> {
  const { graph, input, conversationId, history, signal } = options;
  const memory = options.memory ?? memoryStore;

  const errors = validateGraph(graph).filter((issue) => issue.level === "error");
  if (errors.length > 0) {
    yield { type: "error", message: `Fix the graph before running it: ${errors.map((e) => e.message).join(" ")}` };
    return { ok: false, output: "" };
  }

  const recursionLimit = graph.settings.recursionLimit;
  let finalState: RunStateType | undefined;

  try {
    const ctx: RuntimeContext = {
      anthropic: options.anthropic ?? (await getAiClient()),
      signal,
      conversationId,
      memory,
      history,
      agentLabels: Object.fromEntries(
        graph.nodes.filter((n) => n.type === "agent").map((n) => [n.id, n.data.label]),
      ),
      toolFilter: options.toolFilter,
      maxToolCallsPerRun: options.maxToolCallsPerRun,
    };

    const compiled = compileAgentGraph(graph, ctx);
    const stream = await compiled.stream(
      { input },
      { streamMode: ["custom", "values"], recursionLimit, signal },
    );

    for await (const [mode, chunk] of stream) {
      if (mode === "custom") yield chunk as RunEvent;
      else if (mode === "values") finalState = chunk as RunStateType;
    }
  } catch (error) {
    // Stopping (or timing out) is not a failure: report it as a neutral "stopped" event.
    if (signal.aborted) {
      yield stoppedEvent(signal, options.timeoutMs);
      return { ok: false, output: "", stopped: true };
    }
    const expected = error instanceof GraphRecursionError || (error instanceof Error && error.name === "AbortError");
    if (!expected) console.error("[runtime] run failed:", error);
    yield { type: "error", message: describeRunError(error, recursionLimit) };
    return { ok: false, output: "" };
  }

  // Memory is saved only after a successful run, so threads stay consistent.
  if (finalState) {
    for (const node of graph.nodes) {
      const thread = finalState.threads[node.id];
      if (node.type === "agent" && node.data.memory && thread?.length) {
        await memory.save(conversationId, node.id, thread);
      }
    }
  }

  // A Stop block ended the run early: report its outcome (a designed
  // failure counts as a failed run, like any other error).
  const halt = finalState?.halted;
  if (halt) {
    if (halt.fail) yield { type: "error", message: halt.message };
    return { ok: !halt.fail, output: finalState?.lastOutput ?? "" };
  }

  return { ok: true, output: finalState?.lastOutput ?? "" };
}
