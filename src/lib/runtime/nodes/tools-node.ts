import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { ToolInputError } from "@/lib/tools/server";
import type { RunStateType, RunStateUpdate } from "../state";
import type { AttachedTool, RuntimeContext } from "../types";
import { emitter } from "./agent-node";

const TOOL_TIMEOUT_MS = 60_000;
const MAX_RESULT_CHARS = 100_000;

export interface ToolsNodeSpec {
  agentNodeId: string;
  maxToolCalls: number;
  tools: AttachedTool[];
  ctx: RuntimeContext;
}

function serialize(output: unknown): string {
  const text = typeof output === "string" ? output : JSON.stringify(output, null, 1);
  return text.length > MAX_RESULT_CHARS ? `${text.slice(0, MAX_RESULT_CHARS)}\n...[truncated]` : text;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Tool timed out after ${ms / 1000}s`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tools node (one per agent that has client tools).
 *
 * Executes every `tool_use` block from the agent's last response in parallel,
 * emits start/end events for the chat UI, and appends all `tool_result`
 * blocks in a single user message (the format Claude expects). Then the graph
 * routes back to the agent.
 */
export function createToolsNode(spec: ToolsNodeSpec) {
  const { agentNodeId, maxToolCalls, ctx } = spec;
  const byName = new Map(spec.tools.map((t) => [t.tool.name, t]));

  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    const thread = state.threads[agentNodeId] ?? [];
    const last = thread.at(-1);
    const content = last?.role === "assistant" && Array.isArray(last.content) ? last.content : [];
    const toolUses = content.filter((b): b is Anthropic.Beta.BetaToolUseBlockParam => b.type === "tool_use");

    const alreadyUsed = state.toolCalls[agentNodeId] ?? 0;

    const results = await Promise.all(
      toolUses.map(async (call, index): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
        const attached = byName.get(call.name);
        const started = Date.now();
        emit({
          type: "tool_start",
          callId: call.id,
          agentNodeId,
          toolNodeId: attached?.nodeId ?? null,
          toolName: call.name,
          input: call.input,
          server: false,
        });

        const fail = (message: string): Anthropic.Beta.BetaToolResultBlockParam => {
          emit({ type: "tool_end", callId: call.id, status: "error", output: message, durationMs: Date.now() - started });
          return { type: "tool_result", tool_use_id: call.id, is_error: true, content: message };
        };

        // Safety limit: max tool calls per agent per run.
        if (alreadyUsed + index >= maxToolCalls) {
          return fail(
            `Tool call limit reached (${maxToolCalls} per run). Answer the user with the information you already have.`,
          );
        }
        if (!attached || attached.tool.kind !== "client") {
          return fail(`Unknown tool "${call.name}".`);
        }

        try {
          const output = await withTimeout(attached.tool.execute(call.input, { signal: ctx.signal }), TOOL_TIMEOUT_MS);
          emit({ type: "tool_end", callId: call.id, status: "success", output, durationMs: Date.now() - started });
          return { type: "tool_result", tool_use_id: call.id, content: serialize(output) };
        } catch (error) {
          const message =
            error instanceof ToolInputError || error instanceof Error ? error.message : "Tool failed with an unknown error";
          return fail(message);
        }
      }),
    );

    return {
      threads: { [agentNodeId]: [...thread, { role: "user", content: results }] },
      toolCalls: { [agentNodeId]: toolUses.length },
      pendingToolUse: { [agentNodeId]: false },
      awaitingModel: { [agentNodeId]: true },
    };
  };
}
