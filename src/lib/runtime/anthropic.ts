import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { GraphRecursionError } from "@langchain/langgraph";
import { getModelInfo } from "@/lib/agents/models";

/**
 * The Anthropic client lives only on the server. The API key is read from
 * `ANTHROPIC_API_KEY` by the SDK and is never sent to the browser.
 */
let client: Anthropic | null = null;

export function getAnthropicClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

/**
 * Beta features every agent request opts into:
 *
 * - `thinking-binding-controls-2026-08-01` lets us send
 * `prefix_mismatch_behavior: "drop_block"`. Claude's thinking blocks are bound
 * to the conversation that produced them; if you edit an agent's system prompt
 * or tools mid-conversation, stale thinking blocks are dropped instead of
 * failing the request with a 400.
 * - `server-side-fallback-2026-07-01` + `fallbacks: "default"` (models that
 * support it): if a safety classifier declines a request, Anthropic re-runs
 * it on a recommended fallback model inside the same call.
 */
export function requestOptionsFor(model: string) {
  const supportsFallback = getModelInfo(model).supportsFallback;
  const betas: Anthropic.Beta.AnthropicBeta[] = ["thinking-binding-controls-2026-08-01"];
  if (supportsFallback) betas.push("server-side-fallback-2026-07-01");
  return {
    betas,
    ...(supportsFallback ? { fallbacks: "default" as const } : {}),
  };
}

export class RunAbortedError extends Error {
  constructor() {
    super("Run stopped.");
  }
}

/**
 * The SDK reports streamed tool input it can't parse as a plain `AnthropicError`
 * (there is no dedicated class), so we recognise it by its message.
 */
export function isToolInputParseError(error: unknown): boolean {
  return (
    error instanceof Anthropic.AnthropicError &&
    !(error instanceof Anthropic.APIError) &&
    error.message.startsWith("Unable to parse tool parameter JSON")
  );
}

/** The human-readable part of an API error: never the raw JSON body. */
function apiErrorDetail(error: InstanceType<typeof Anthropic.APIError>): string {
  if (error.apiMessage) return error.apiMessage;
  if (error.type) return error.type.replace(/_/g, " ");
  return error.status ? `HTTP ${error.status}` : "no details";
}

function describeApiError(error: InstanceType<typeof Anthropic.APIError>): string {
  const detail = apiErrorDetail(error);
  if (error instanceof Anthropic.AuthenticationError) {
    return "Anthropic rejected the API key. Set a valid ANTHROPIC_API_KEY in .env and restart the server.";
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return `Your Anthropic API key can't use this model or feature: ${detail}`;
  }
  if (error instanceof Anthropic.NotFoundError) return `Model or endpoint not found: ${detail}`;
  if (error instanceof Anthropic.RateLimitError || error.type === "rate_limit_error") {
    return "Rate limited by the Anthropic API. Wait a moment and try again.";
  }
  if (error instanceof Anthropic.BadRequestError) return `The Anthropic API rejected the request: ${detail}`;
  // A mid-stream `error` event arrives as an APIError without a status, so also check its type.
  if (error instanceof Anthropic.InternalServerError || error.type === "overloaded_error" || error.type === "api_error") {
    return "The Anthropic API is temporarily unavailable or overloaded. Please retry.";
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return "Couldn't reach the Anthropic API. Check your network connection.";
  }
  return `Anthropic API error${error.status ? ` (${error.status})` : ""}: ${detail}`;
}

/** Turn SDK / LangGraph errors into messages a builder user can act on. */
export function describeRunError(error: unknown, recursionLimit?: number): string {
  if (error instanceof RunAbortedError) return error.message;
  if (isToolInputParseError(error)) {
    return "Claude returned a tool call with malformed input. Send your message again to retry.";
  }
  if (error instanceof Anthropic.APIError) return describeApiError(error);
  if (error instanceof GraphRecursionError) {
    return `Stopped after reaching the recursion limit${recursionLimit ? ` (${recursionLimit} steps)` : ""}. Check your graph for loops, or raise the limit in Agent settings.`;
  }
  if (error instanceof Error) {
    if (error.name === "AbortError") return "Run stopped.";
    // OpenAI-compatible providers (Gemini/OpenAI) phrase their own errors.
    if (/^(Gemini|OpenAI) API/.test(error.message)) return error.message;
    if (/authentication method|api[_ ]?key/i.test(error.message)) {
      return "No Anthropic credentials found. Set ANTHROPIC_API_KEY in .env and restart the server.";
    }
    // Other SDK-side failures happen mid-response, e.g. the connection dropped while streaming.
    if (error instanceof Anthropic.AnthropicError) {
      return `The response from the Anthropic API was interrupted (${error.message.slice(0, 200)}). Please retry.`;
    }
    return error.message;
  }
  return "Unknown error";
}
