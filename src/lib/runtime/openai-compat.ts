import "server-only";

import type Anthropic from "@anthropic-ai/sdk";

/**
 * An OpenAI-compatible chat client shaped like the slice of the Anthropic
 * client the runtime uses (`beta.messages.stream` / `beta.messages.create`).
 *
 * This is the provider seam behind Admin → Settings → AI provider: Gemini
 * (via its OpenAI-compatible endpoint) and OpenAI itself both speak this
 * protocol, so one adapter serves both. Claude keeps the real SDK client.
 *
 * Conversion notes:
 * - The request's Claude model id is ignored; every call uses the model from
 *   the admin settings (that is the point of the one-setting swap).
 * - Anthropic-only request features (thinking, prompt caching, betas,
 *   fallbacks) have no equivalent here and are dropped.
 * - Server tools (Anthropic web search) are dropped: this protocol has no
 *   server-side tools. Client tools become OpenAI function tools.
 * - Thinking blocks in replayed history are dropped; tool calls/results are
 *   converted to OpenAI tool_calls / tool messages.
 */

export interface OpenAiCompatConfig {
  /** "Gemini" | "OpenAI" — prefixes error messages. */
  label: string;
  /** Base URL without a trailing slash, e.g. https://api.openai.com/v1 */
  baseUrl: string;
  apiKey: string;
  /** The model every request uses for this provider. */
  model: string;
  /** Env var name mentioned in the missing-key message. */
  envName: string;
}

type AnyRecord = Record<string, unknown>;

interface CompatMessage {
  id: string;
  type: "message";
  role: "assistant";
  model: string;
  content: unknown[];
  stop_reason: string;
  usage: { input_tokens: number; output_tokens: number };
}

function toolResultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((b) => {
        const block = b as AnyRecord;
        return block.type === "text" ? String(block.text ?? "") : `[${String(block.type)}]`;
      })
      .join("\n");
  }
  return content == null ? "" : JSON.stringify(content);
}

/**
 * Gemini attaches a `thought_signature` (extra_content) to every tool call
 * and expects it echoed back when the call is replayed in the next request,
 * or the follow-up call fails. The runtime's history keeps only
 * { id, name, input }, so signatures are cached here per tool-call id for
 * the life of the server process — long enough for every tool loop.
 */
type SignatureCache = Map<string, unknown>;

/** Anthropic thread → OpenAI chat messages. */
function toOpenAiMessages(params: AnyRecord, signatures: SignatureCache): AnyRecord[] {
  const out: AnyRecord[] = [];
  if (typeof params.system === "string" && params.system.trim()) {
    out.push({ role: "system", content: params.system });
  }
  const messages = Array.isArray(params.messages) ? params.messages : [];
  for (const raw of messages) {
    const msg = raw as AnyRecord;
    const role = msg.role === "assistant" ? "assistant" : "user";
    if (typeof msg.content === "string") {
      if (msg.content) out.push({ role, content: msg.content });
      continue;
    }
    if (!Array.isArray(msg.content)) continue;
    const textParts: string[] = [];
    const toolCalls: AnyRecord[] = [];
    const toolMessages: AnyRecord[] = [];
    for (const rawBlock of msg.content) {
      const block = rawBlock as AnyRecord;
      switch (block.type) {
        case "text":
          if (typeof block.text === "string" && block.text) textParts.push(block.text);
          break;
        case "tool_use": {
          const callId = String(block.id ?? `call_${toolCalls.length}`);
          const toolCall: AnyRecord = {
            id: callId,
            type: "function",
            function: {
              name: String(block.name ?? ""),
              arguments: JSON.stringify(block.input ?? {}),
            },
          };
          const signature = signatures.get(callId);
          if (signature) toolCall.extra_content = signature;
          toolCalls.push(toolCall);
          break;
        }
        case "server_tool_use":
          textParts.push(`[Called ${String(block.name ?? "a server tool")} with ${JSON.stringify(block.input ?? {})}]`);
          break;
        case "tool_result":
          toolMessages.push({
            role: "tool",
            tool_call_id: String(block.tool_use_id ?? ""),
            content: toolResultText(block.content),
          });
          break;
        default:
          if (typeof block.type === "string" && block.type.endsWith("_tool_result")) {
            textParts.push(`[${block.type.replace(/_/g, " ")}: ${toolResultText(block.content).slice(0, 2000)}]`);
          }
          // thinking / redacted_thinking / fallback blocks are dropped.
      }
    }
    // Tool results must directly follow the assistant tool call, so they go
    // out before any text the same user turn carried.
    out.push(...toolMessages);
    if (role === "assistant" && toolCalls.length > 0) {
      out.push({ role, content: textParts.join("") || null, tool_calls: toolCalls });
    } else if (textParts.length > 0) {
      out.push({ role, content: textParts.join("\n") });
    }
  }
  return out;
}

/** Anthropic tool definitions → OpenAI function tools (client tools only). */
function toOpenAiTools(params: AnyRecord): AnyRecord[] | undefined {
  const tools = Array.isArray(params.tools) ? params.tools : [];
  const out: AnyRecord[] = [];
  for (const raw of tools) {
    const def = raw as AnyRecord;
    // Server tools carry a `type` like "web_search_20260209"; they cannot run here.
    if (typeof def.type === "string") continue;
    if (typeof def.name !== "string" || !def.input_schema) continue;
    out.push({
      type: "function",
      function: {
        name: def.name,
        description: typeof def.description === "string" ? def.description : "",
        parameters: def.input_schema,
      },
    });
  }
  return out.length > 0 ? out : undefined;
}

function toRequestBody(
  cfg: OpenAiCompatConfig,
  params: AnyRecord,
  stream: boolean,
  signatures: SignatureCache,
): AnyRecord {
  const body: AnyRecord = {
    model: cfg.model,
    messages: toOpenAiMessages(params, signatures),
    stream,
  };
  if (typeof params.max_tokens === "number") body.max_tokens = params.max_tokens;
  const tools = toOpenAiTools(params);
  if (tools) {
    body.tools = tools;
    const choice = params.tool_choice as AnyRecord | undefined;
    body.tool_choice = choice?.type === "none" ? "none" : "auto";
  }
  if (stream) body.stream_options = { include_usage: true };
  const format = (params.output_config as AnyRecord | undefined)?.format as AnyRecord | undefined;
  if (format?.type === "json_schema" && format.schema) {
    body.response_format = {
      type: "json_schema",
      json_schema: { name: "response", schema: format.schema, strict: false },
    };
  }
  return body;
}

function finishReasonToStop(reason: string | null | undefined): string {
  switch (reason) {
    case "tool_calls":
    case "function_call":
      return "tool_use";
    case "length":
      return "max_tokens";
    case "content_filter":
      return "refusal";
    default:
      return "end_turn";
  }
}

function parseToolInput(args: string): unknown {
  try {
    return JSON.parse(args);
  } catch {
    return {};
  }
}

/** OpenAI choice → the Anthropic-shaped message the runtime consumes. */
function toCompatMessage(cfg: OpenAiCompatConfig, json: AnyRecord, signatures: SignatureCache): CompatMessage {
  const choice = (Array.isArray(json.choices) ? json.choices[0] : undefined) as AnyRecord | undefined;
  const message = (choice?.message ?? {}) as AnyRecord;
  const content: unknown[] = [];
  if (typeof message.content === "string" && message.content) {
    content.push({ type: "text", text: message.content });
  }
  const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
  calls.forEach((rawCall, i) => {
    const call = rawCall as AnyRecord;
    const fn = (call.function ?? {}) as AnyRecord;
    const callId = String(call.id ?? `call_${i}`);
    if (call.extra_content) signatures.set(callId, call.extra_content);
    content.push({
      type: "tool_use",
      id: callId,
      name: String(fn.name ?? ""),
      input: parseToolInput(typeof fn.arguments === "string" ? fn.arguments : "{}"),
    });
  });
  const usage = (json.usage ?? {}) as AnyRecord;
  return {
    id: String(json.id ?? `${cfg.label.toLowerCase()}-message`),
    type: "message",
    role: "assistant",
    model: String(json.model ?? cfg.model),
    content,
    // Gemini reports finish_reason "stop" even for tool calls; the presence
    // of a tool call is the reliable signal.
    stop_reason:
      calls.length > 0 ? "tool_use" : finishReasonToStop(choice?.finish_reason as string | null),
    usage: {
      input_tokens: Number(usage.prompt_tokens ?? 0),
      output_tokens: Number(usage.completion_tokens ?? 0),
    },
  };
}

async function readError(cfg: OpenAiCompatConfig, response: Response): Promise<Error> {
  let detail = "";
  try {
    const text = await response.text();
    try {
      const parsed = JSON.parse(text) as AnyRecord;
      // Gemini's error body can be a one-element array of { error: {...} }.
      const root = (Array.isArray(parsed) ? parsed[0] : parsed) as AnyRecord;
      const err = root.error as AnyRecord | undefined;
      detail = String(err?.message ?? root.message ?? text.slice(0, 300));
    } catch {
      detail = text.slice(0, 300);
    }
  } catch {
    detail = "";
  }
  if (response.status === 401 || response.status === 403) {
    return new Error(
      `${cfg.label} API key was rejected (${response.status}). Check the key in Admin → Settings.${detail ? ` ${detail}` : ""}`,
    );
  }
  if (response.status === 429) {
    return new Error(`${cfg.label} API rate limit hit. Wait a moment and try again.${detail ? ` ${detail}` : ""}`);
  }
  return new Error(`${cfg.label} API error (${response.status})${detail ? `: ${detail}` : ""}`);
}

function missingKeyError(cfg: OpenAiCompatConfig): Error {
  return new Error(
    `${cfg.label} API key is not set. Paste it in Admin → Settings (AI provider), or set ${cfg.envName} in the server environment.`,
  );
}

async function createMessage(
  cfg: OpenAiCompatConfig,
  params: AnyRecord,
  signatures: SignatureCache,
  signal?: AbortSignal,
): Promise<CompatMessage> {
  if (!cfg.apiKey) throw missingKeyError(cfg);
  const body = toRequestBody(cfg, params, false, signatures);
  const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const error = await readError(cfg, response);
    // Some providers reject json_schema response formats; retry once with a
    // plain JSON object format plus the schema spelled out in the system text.
    if (body.response_format && response.status === 400) {
      const retryBody: AnyRecord = {
        ...body,
        response_format: { type: "json_object" },
        messages: [
          ...(body.messages as AnyRecord[]),
          {
            role: "system",
            content: `Reply with a single JSON object matching this schema: ${JSON.stringify(
              ((body.response_format as AnyRecord).json_schema as AnyRecord).schema,
            )}`,
          },
        ],
      };
      const retry = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(retryBody),
        signal,
      });
      if (retry.ok) return toCompatMessage(cfg, (await retry.json()) as AnyRecord, signatures);
    }
    throw error;
  }
  return toCompatMessage(cfg, (await response.json()) as AnyRecord, signatures);
}

interface CompatStream {
  [Symbol.asyncIterator](): AsyncIterator<unknown>;
  finalMessage(): Promise<CompatMessage>;
}

function streamMessage(
  cfg: OpenAiCompatConfig,
  params: AnyRecord,
  signatures: SignatureCache,
  signal?: AbortSignal,
): CompatStream {
  let resolveFinal!: (m: CompatMessage) => void;
  let rejectFinal!: (e: unknown) => void;
  const finalPromise = new Promise<CompatMessage>((resolve, reject) => {
    resolveFinal = resolve;
    rejectFinal = reject;
  });
  // If the consumer stops iterating early (abort), nobody awaits this promise.
  finalPromise.catch(() => {});

  async function* events(): AsyncGenerator<unknown> {
    try {
      if (!cfg.apiKey) throw missingKeyError(cfg);
      const body = toRequestBody(cfg, params, true, signatures);
      const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
      if (!response.ok || !response.body) throw await readError(cfg, response);

      let text = "";
      let textStarted = false;
      const toolAcc = new Map<number, { id: string; name: string; args: string; extra?: unknown }>();
      let finishReason: string | null = null;
      let usage: AnyRecord | null = null;
      let responseId = "";
      let responseModel = cfg.model;

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const data = trimmed.slice(5).trim();
          if (data === "[DONE]") continue;
          let chunk: AnyRecord;
          try {
            chunk = JSON.parse(data) as AnyRecord;
          } catch {
            continue;
          }
          if (typeof chunk.id === "string") responseId = chunk.id;
          if (typeof chunk.model === "string") responseModel = chunk.model;
          if (chunk.usage) usage = chunk.usage as AnyRecord;
          const choice = (Array.isArray(chunk.choices) ? chunk.choices[0] : undefined) as AnyRecord | undefined;
          if (!choice) continue;
          if (typeof choice.finish_reason === "string") finishReason = choice.finish_reason;
          const delta = (choice.delta ?? {}) as AnyRecord;
          if (typeof delta.content === "string" && delta.content) {
            if (!textStarted) {
              textStarted = true;
              yield { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } };
            }
            text += delta.content;
            yield { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: delta.content } };
          }
          const calls = Array.isArray(delta.tool_calls) ? delta.tool_calls : [];
          for (const rawCall of calls) {
            const call = rawCall as AnyRecord;
            const index = Number(call.index ?? 0);
            const acc = toolAcc.get(index) ?? { id: "", name: "", args: "" };
            if (typeof call.id === "string" && call.id) acc.id = call.id;
            if (call.extra_content) acc.extra = call.extra_content;
            const fn = (call.function ?? {}) as AnyRecord;
            if (typeof fn.name === "string" && fn.name) acc.name = fn.name;
            if (typeof fn.arguments === "string") acc.args += fn.arguments;
            toolAcc.set(index, acc);
          }
        }
      }
      if (textStarted) yield { type: "content_block_stop", index: 0 };

      const content: unknown[] = [];
      if (text) content.push({ type: "text", text });
      for (const [index, acc] of [...toolAcc.entries()].sort((a, b) => a[0] - b[0])) {
        const callId = acc.id || `call_${index}`;
        if (acc.extra) signatures.set(callId, acc.extra);
        content.push({
          type: "tool_use",
          id: callId,
          name: acc.name,
          input: parseToolInput(acc.args || "{}"),
        });
      }
      const message: CompatMessage = {
        id: responseId || `${cfg.label.toLowerCase()}-message`,
        type: "message",
        role: "assistant",
        model: responseModel,
        content,
        // Gemini reports finish_reason "stop" even for tool calls; the
        // presence of a tool call is the reliable signal.
        stop_reason: toolAcc.size > 0 ? "tool_use" : finishReasonToStop(finishReason),
        usage: {
          input_tokens: Number(usage?.prompt_tokens ?? 0),
          output_tokens: Number(usage?.completion_tokens ?? 0),
        },
      };
      resolveFinal(message);
    } catch (error) {
      rejectFinal(error);
      throw error;
    }
  }

  const generator = events();
  return {
    [Symbol.asyncIterator]() {
      return generator as AsyncIterator<unknown>;
    },
    finalMessage() {
      return finalPromise;
    },
  };
}

/** Build the Anthropic-shaped client backed by an OpenAI-compatible API. */
export function createOpenAiCompatClient(cfg: OpenAiCompatConfig): Anthropic {
  const signatures: SignatureCache = new Map();
  const client = {
    beta: {
      messages: {
        stream: (params: AnyRecord, options?: { signal?: AbortSignal }) =>
          streamMessage(cfg, params, signatures, options?.signal),
        create: (params: AnyRecord, options?: { signal?: AbortSignal }) =>
          createMessage(cfg, params, signatures, options?.signal),
      },
    },
  };
  return client as unknown as Anthropic;
}
