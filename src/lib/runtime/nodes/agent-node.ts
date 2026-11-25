import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import type { AgentNodeData } from "@/lib/agents/schema";
import type { RunEvent } from "../events";
import { isToolInputParseError, requestOptionsFor, RunAbortedError } from "../anthropic";
import type { RunStateType, RunStateUpdate } from "../state";
import { EMPTY_REPLY_CONTENT, FAILED_RUN_CONTENT } from "../transcript";
import type { AttachedTool, RuntimeContext } from "../types";

type Thread = Anthropic.Beta.BetaMessageParam[];
type Block = Anthropic.Beta.BetaContentBlock;
type BlockParam = Anthropic.Beta.BetaContentBlockParam;

const MAX_PAUSE_CONTINUATIONS = 5;
const MAX_STREAM_RETRIES = 2;
const MAX_MEMORY_MESSAGES = 80;

/** Placeholders the run route saves instead of a reply. They are not answers, so never replay them to Claude. */
const PLACEHOLDER_REPLIES = new Set([FAILED_RUN_CONTENT, EMPTY_REPLY_CONTENT]);

export interface AgentNodeSpec {
  nodeId: string;
  data: AgentNodeData;
  tools: AttachedTool[];
  ctx: RuntimeContext;
}

export function emitter(config: LangGraphRunnableConfig) {
  return (event: RunEvent) => config.writer?.(event);
}

/**
 * Prepare an assistant response for the next request.
 *
 * Normally the content goes back unchanged (thinking blocks included: Claude
 * needs them to continue a tool loop). After a mid-response *fallback* (the
 * request was declined and re-run on another model), blocks the declined
 * model produced before the 'fallback' marker must not be echoed — except
 * text and completed server-tool calls. Empty text blocks are always dropped:
 * the API rejects them when they are sent back.
 */
export function contentForHistory(content: Block[]): BlockParam[] {
  const boundary = content.map((b) => b.type).lastIndexOf("fallback");
  const completedServerCalls = new Set(
    content.flatMap((b) => ("tool_use_id" in b && typeof b.tool_use_id === "string" ? [b.tool_use_id] : [])),
  );
  return content.filter((block, i) => {
    if (block.type === "text") return block.text.trim() !== "";
    if (boundary === -1 || i >= boundary) return true;
    if (block.type === "server_tool_use") return completedServerCalls.has(block.id);
    return block.type.endsWith("_tool_result");
  }) as BlockParam[];
}

/** Does a response carry anything besides reasoning? A turn without it can't be replayed later. */
function hasReplyContent(content: BlockParam[]): boolean {
  return content.some((b) => b.type !== "thinking" && b.type !== "redacted_thinking" && b.type !== "fallback");
}

/** Rebuild a plain-text thread from the conversation saved in the database. */
function threadFromHistory(history: RuntimeContext["history"]): Thread {
  const thread: Thread = [];
  for (const m of history) {
    const noReply = m.role === "assistant" && (!m.content.trim() || PLACEHOLDER_REPLIES.has(m.content));
    if (noReply) {
      // Skip the whole exchange: an empty reply is rejected by the API, and the user turn
      // that got no real answer (e.g. a declined request) shouldn't be replayed either.
      if (thread.at(-1)?.role === "user") thread.pop();
      continue;
    }
    if (m.content.trim()) thread.push({ role: m.role, content: m.content });
  }
  // A conversation must open with a user turn; the saved window can start mid-exchange.
  while (thread[0]?.role === "assistant") thread.shift();
  return thread;
}

/** A user message that only carries tool results (part of a tool loop, not something the user said). */
function isToolResultTurn(message: Anthropic.Beta.BetaMessageParam): boolean {
  return message.role === "user" && Array.isArray(message.content) && message.content.some((b) => b.type === "tool_result");
}

/** Keep stored threads bounded: drop the oldest turns, starting cleanly at a user text turn. */
export function trimThread(thread: Thread): Thread {
  if (thread.length <= MAX_MEMORY_MESSAGES) return thread;
  let start = thread.length - MAX_MEMORY_MESSAGES;
  while (start < thread.length) {
    const m = thread[start];
    if (m.role === "user" && !isToolResultTurn(m)) break;
    start++;
  }
  return thread.slice(start);
}

/**
 * Drop the latest exchange: the last user turn and everything after it (partial
 * reply, tool calls). Used after a refusal: the docs say to discard the declined
 * partial, and replaying the request that triggered it would likely be declined again.
 */
function withoutLastUserTurn(thread: Thread): Thread {
  for (let i = thread.length - 1; i >= 0; i--) {
    if (thread[i].role === "user" && !isToolResultTurn(thread[i])) return thread.slice(0, i);
  }
  return [];
}

const clipText = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);

function toolResultText(content: Anthropic.Beta.BetaToolResultBlockParam["content"]): string {
  if (typeof content === "string") return content;
  return (content ?? []).map((b) => (b.type === "text" ? b.text : `[${b.type}]`)).join("\n");
}

/**
 * The API rejects `tool_use` / `tool_result` blocks in the history of a request
 * that defines no tools. When an agent's tools are removed mid-conversation,
 * rewrite those blocks as plain text so its memory stays usable.
 */
export function toolBlocksToText(thread: Thread): Thread {
  const toolNames = new Map<string, string>();
  let changed = false;
  const next = thread.map((message): Anthropic.Beta.BetaMessageParam => {
    if (message.role === "system" || typeof message.content === "string") return message;
    const content = message.content.map((block): BlockParam => {
      switch (block.type) {
        case "tool_use":
        case "server_tool_use":
        case "mcp_tool_use":
          changed = true;
          toolNames.set(block.id, block.name);
          return { type: "text", text: `[Called ${block.name} with ${clipText(JSON.stringify(block.input ?? {}), 500)}]` };
        case "tool_result":
          changed = true;
          return {
            type: "text",
            text: `[${toolNames.get(block.tool_use_id) ?? "Tool"} ${block.is_error ? "failed" : "returned"}: ${clipText(toolResultText(block.content), 2000) || "(empty)"}]`,
          };
        case "text":
          // Drop citations: they can point at search results that are being removed.
          return { type: "text", text: block.text };
        default:
          if (block.type.endsWith("_tool_result")) {
            changed = true;
            return { type: "text", text: `[${block.type.replace(/_/g, " ")}]` };
          }
          return block;
      }
    });
    return { ...message, content };
  });
  return changed ? next : thread;
}

/** The user turn this agent responds to, including the previous agent's output in multi-agent flows. */
function buildUserTurn(state: RunStateType, spec: AgentNodeSpec): Anthropic.Beta.BetaMessageParam {
  // A logic block (Set, Code, Loop…) may have rewritten the working text:
  // the agent then answers that text instead of the original message.
  const baseText = state.text || state.input;
  const previous = state.lastAgentId ? spec.ctx.agentLabels[state.lastAgentId] : null;
  if (!previous || !state.lastOutput) return { role: "user", content: baseText };
  return {
    role: "user",
    content: [
      { type: "text", text: baseText },
      {
        type: "text",
        text:
          `<previous_step_agent="${previous}">\n${state.lastOutput}\n</previous_step>\n\n` +
          "The block above is the output of the previous step in this workflow. Use it to respond to the user's message.",
      },
    ],
  };
}

/**
 * Agent (LLM) node.
 *
 * One execution = one model "turn" that streams tokens to the client. If
 * Claude asks for client tools, we record the request and the conditional
 * edge sends the graph to this agent's tools node, which loops back here.
 */
export function createAgentNode(spec: AgentNodeSpec) {
  const { nodeId, data, tools, ctx } = spec;
  const toolDefinitions = tools.map((t) => t.tool.definition);
  const serverToolNodes = new Map(tools.filter((t) => t.tool.kind === "server").map((t) => [t.tool.name, t.nodeId]));
  // Web search's dynamic filtering runs server-side code execution: attribute it to the web search node.
  const webSearchNode = serverToolNodes.get("web_search");
  if (webSearchNode && !serverToolNodes.has("code_execution")) serverToolNodes.set("code_execution", webSearchNode);

  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "agent", label: data.label });

    // 1. Build the thread: memory (or saved history) + the new user turn.
    let thread: Thread = state.threads[nodeId] ?? [];
    if (!state.threads[nodeId] && data.memory) {
      thread = (await ctx.memory.load(ctx.conversationId, nodeId)) ?? threadFromHistory(ctx.history);
      // The agent's tools were removed since the last turn: keep the old tool calls as text.
      if (toolDefinitions.length === 0) thread = toolBlocksToText(thread);
    }
    if (!state.awaitingModel[nodeId]) thread = [...thread, buildUserTurn(state, spec)];

    const toolCap = ctx.maxToolCallsPerRun
      ? Math.min(data.maxToolCalls, ctx.maxToolCallsPerRun)
      : data.maxToolCalls;
    const toolLimitReached = (state.toolCalls[nodeId] ?? 0) >= toolCap;
    let finalText = "";

    // 2. Call Claude, continuing while a server tool pauses the turn.
    for (let continuation = 0; ; continuation++) {
      const message = await streamTurn(thread, toolLimitReached, emit);

      emit({
        type: "usage",
        nodeId,
        model: message.model,
        inputTokens: message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0) + (message.usage.cache_creation_input_tokens ?? 0),
        outputTokens: message.usage.output_tokens,
      });

      if (message.stop_reason === "refusal") {
        const category = message.stop_details?.category;
        emit({
          type: "notice",
          level: "warning",
          nodeId,
          message: `Claude declined to continue this response${category ? ` (${category.replace(/_/g, " ")})` : ""}.`,
        });
        // Discard the declined exchange (and any partial reply) so memory never replays it.
        thread = withoutLastUserTurn(thread);
        finalText = "";
        break;
      }

      const content = contentForHistory(message.content);
      // An empty or reasoning-only response is not kept: the API rejects empty turns in history.
      if (hasReplyContent(content)) thread = [...thread, { role: "assistant", content }];
      finalText += message.content
        .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");

      // Tool calls as they will be replayed (blocks dropped at a fallback boundary are excluded).
      const toolUses = content.filter((b): b is Anthropic.Beta.BetaToolUseBlockParam => b.type === "tool_use");

      if (message.stop_reason === "pause_turn" && continuation < MAX_PAUSE_CONTINUATIONS) continue;

      if (message.stop_reason === "max_tokens") {
        emit({
          type: "notice",
          level: "warning",
          nodeId,
          message: `"${data.label}" hit its Max tokens limit (${data.maxTokens.toLocaleString()}). Raise it in the agent settings for longer answers.`,
        });
        // A tool input cut off at max_tokens may parse but be incomplete: don't run it.
        thread = closeDanglingToolUses(thread, toolUses, "Not executed: the response was cut off at max_tokens.");
        break;
      }

      if (message.stop_reason === "tool_use" && toolUses.length > 0) {
        return {
          threads: { [nodeId]: thread },
          pendingToolUse: { [nodeId]: true },
          awaitingModel: { [nodeId]: false },
        };
      }
      break;
    }

    // 3. Final answer: the node sends node_end and returns its update.
    emit({ type: "node_end", nodeId });
    return {
      threads: { [nodeId]: trimThread(thread) },
      pendingToolUse: { [nodeId]: false },
      awaitingModel: { [nodeId]: false },
      outputs: { [nodeId]: finalText },
      lastOutput: finalText,
      lastAgentId: nodeId,
    };
  };

  /** Stream one request to Claude, forwarding tokens and server-tool activity as RunEvents. */
  async function streamTurn(thread: Thread, toolLimitReached: boolean, emit: (e: RunEvent) => void) {
    const params: Anthropic.Beta.MessageCreateParamsStreaming = {
      model: data.model,
      max_tokens: data.maxTokens,
      ...(data.systemPrompt.trim() ? { system: data.systemPrompt } : {}),
      messages: thread,
      ...(toolDefinitions.length ? { tools: toolDefinitions } : {}),
      // Safety limit reached: let Claude answer, but no more tool calls.
      ...(toolDefinitions.length && toolLimitReached ? { tool_choice: { type: "none" as const } } : {}),
      thinking: {
        type: "adaptive",
        display: data.showThinking ? "summarized" : "omitted",
        block_binding: { prefix_mismatch_behavior: "drop_block" },
      },
      output_config: { effort: data.effort },
      // Automatic prompt caching of the growing conversation prefix.
      cache_control: { type: "ephemeral" },
      ...requestOptionsFor(data.model),
      stream: true,
    };

    for (let attempt = 0; ; attempt++) {
      if (ctx.signal.aborted) throw new RunAbortedError();
      // Once part of this response reached the chat, retrying would show it twice.
      let sentOutput = false;
      const send = (event: RunEvent) => {
        sentOutput = true;
        emit(event);
      };
      try {
        const stream = ctx.anthropic.beta.messages.stream(params, { signal: ctx.signal });
        const serverCalls = new Map<number, { id: string; name: string; json: string; started: number }>();
        const startedAt = new Map<string, number>();

        for await (const event of stream) {
          if (event.type === "content_block_start") {
            const block = event.content_block;
            if (block.type === "server_tool_use") {
              serverCalls.set(event.index, { id: block.id, name: block.name, json: "", started: Date.now() });
            } else if (block.type === "web_search_tool_result") {
              const results = block.content;
              send({
                type: "tool_end",
                callId: block.tool_use_id,
                status: Array.isArray(results) ? "success" : "error",
                output: Array.isArray(results)
                  ? results.map((r) => ({ title: r.title, url: r.url, age: r.page_age }))
                  : { error: results.error_code },
                durationMs: Date.now() - (startedAt.get(block.tool_use_id) ?? Date.now()),
              });
            } else if (block.type.endsWith("_tool_result") && "tool_use_id" in block) {
              // Any other server tool result (e.g. code execution behind web search filtering).
              const { status, output } = summarizeServerToolResult(block.content);
              send({
                type: "tool_end",
                callId: block.tool_use_id,
                status,
                output,
                durationMs: Date.now() - (startedAt.get(block.tool_use_id) ?? Date.now()),
              });
            } else if (block.type === "fallback") {
              send({
                type: "notice",
                level: "info",
                nodeId,
                message: `Switched from ${block.from.model} to ${block.to.model} to finish this response.`,
              });
            }
          } else if (event.type === "content_block_delta") {
            const delta = event.delta;
            if (delta.type === "text_delta") send({ type: "text", nodeId, text: delta.text });
            else if (delta.type === "thinking_delta" && data.showThinking && delta.thinking) {
              send({ type: "thinking", nodeId, text: delta.thinking });
            } else if (delta.type === "input_json_delta") {
              const call = serverCalls.get(event.index);
              if (call) call.json += delta.partial_json;
            }
          } else if (event.type === "content_block_stop") {
            const call = serverCalls.get(event.index);
            if (call) {
              let input: unknown = call.json;
              try {
                input = call.json ? JSON.parse(call.json) : {};
              } catch {
                // keep the raw string
              }
              startedAt.set(call.id, call.started);
              send({
                type: "tool_start",
                callId: call.id,
                agentNodeId: nodeId,
                toolNodeId: serverToolNodes.get(call.name) ?? null,
                toolName: call.name,
                input,
                server: true,
              });
            }
          }
        }
        return await stream.finalMessage();
      } catch (error) {
        if (ctx.signal.aborted) throw new RunAbortedError();
        // Retry only unparseable tool input, and only if nothing from this response was shown yet.
        if (!isToolInputParseError(error) || sentOutput || attempt >= MAX_STREAM_RETRIES) throw error;
        emit({ type: "notice", level: "info", nodeId, message: "Claude produced malformed tool input. Retrying…" });
      }
    }
  }
}

/** If we won't run a turn's tool calls, answer them with errors so the thread stays valid for memory. */
function closeDanglingToolUses(thread: Thread, toolUses: { id: string }[], reason: string): Thread {
  if (toolUses.length === 0) return thread;
  return [
    ...thread,
    {
      role: "user",
      content: toolUses.map((t) => ({ type: "tool_result" as const, tool_use_id: t.id, is_error: true, content: reason })),
    },
  ];
}

/** Condense a server tool result block (code execution, web fetch, …) for the chat UI. */
function summarizeServerToolResult(content: unknown): { status: "success" | "error"; output: unknown } {
  if (!content || typeof content !== "object") return { status: "success", output: content ?? null };
  const c = content as Record<string, unknown>;
  if (typeof c.error_code === "string") return { status: "error", output: { error: c.error_code } };
  if ("stdout" in c || "stderr" in c) {
    const clip = (v: unknown) => (typeof v === "string" && v.length > 4000 ? `${v.slice(0, 4000)}…` : v);
    const failed = typeof c.return_code === "number" && c.return_code !== 0;
    return { status: failed ? "error" : "success", output: { stdout: clip(c.stdout), stderr: clip(c.stderr) || undefined, return_code: c.return_code } };
  }
  return { status: "success", output: content };
}
