import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { z } from "zod";
import { HANDLES, type RouterNodeData } from "@/lib/agents/schema";
import { requestOptionsFor } from "../anthropic";
import type { RunEvent } from "../events";
import type { RunStateType, RunStateUpdate } from "../state";
import type { RuntimeContext } from "../types";
import { emitter } from "./agent-node";

export interface RouterNodeSpec {
  nodeId: string;
  data: RouterNodeData;
  ctx: RuntimeContext;
  /** Route ids that end the run immediately: not connected, or connected straight to an End node */
  endings?: Map<string, "unconnected" | "end">;
}

/** Keyword mode: the first route with a matching keyword wins. */
export function routeByKeyword(data: RouterNodeData, text: string): string {
  const haystack = text.toLowerCase();
  const match = data.routes.find((route) =>
    route.keywords.some((k) => k.trim() && haystack.includes(k.trim().toLowerCase())),
  );
  return match?.id ?? HANDLES.defaultRoute;
}

/**
 * LLM mode: ask Claude to classify the text into one of the routes.
 * Structured outputs (`output_config.format`) guarantee we get back valid JSON
 * whose `route` is one of the allowed ids.
 */
async function routeWithClaude(spec: RouterNodeSpec, text: string, emit: (event: RunEvent) => void) {
  const { data, ctx } = spec;
  const ids = [...data.routes.map((r) => r.id), HANDLES.defaultRoute];
  const routeList = data.routes
    .map((r) => `- "${r.id}" (${r.label}): ${r.description || "no description"}`)
    .join("\n");

  const response = await ctx.anthropic.beta.messages.create(
    {
      model: data.model,
      max_tokens: 4096,
      system:
        "You are a routing classifier inside an AI workflow. Pick the single best route for the input. " +
        `Use "${HANDLES.defaultRoute}" only if no route fits.` +
        (data.instructions.trim() ? `\n\nAdditional instructions:\n${data.instructions}` : ""),
      messages: [
        {
          role: "user",
          content: `Routes:\n${routeList}\n- "${HANDLES.defaultRoute}": none of the above\n\n<input>\n${text}\n</input>`,
        },
      ],
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              route: { type: "string", enum: ids },
              reason: { type: "string", description: "One short sentence explaining the choice" },
            },
            required: ["route", "reason"],
            additionalProperties: false,
          },
        },
      },
      ...requestOptionsFor(data.model),
    },
    { signal: ctx.signal },
  );

  // The classifier is a billed Claude call like any agent turn: count it in the run's tokens.
  const { usage } = response;
  emit({
    type: "usage",
    nodeId: spec.nodeId,
    model: response.model,
    inputTokens: usage.input_tokens + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
    outputTokens: usage.output_tokens,
  });

  const textBlock = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text");
  const parsed = z
    .object({ route: z.string(), reason: z.string().optional() })
    .safeParse(textBlock ? safeJson(textBlock.text) : null);

  if (!parsed.success || !ids.includes(parsed.data.route)) {
    return { routeId: HANDLES.defaultRoute, reason: "Classifier gave no valid route; using default." };
  }
  return { routeId: parsed.data.route, reason: parsed.data.reason };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Conditional / Router node: picks a branch and records it in state for the conditional edge. */
export function createRouterNode(spec: RouterNodeSpec) {
  const { nodeId, data } = spec;

  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "router", label: data.label });

    const text = data.input === "last_output" && state.lastOutput ? state.lastOutput : state.input;
    const { routeId, reason } =
      data.mode === "keyword"
        ? { routeId: routeByKeyword(data, text), reason: undefined }
        : await routeWithClaude(spec, text, emit);

    const routeLabel = data.routes.find((r) => r.id === routeId)?.label ?? "Default";
    emit({ type: "route", nodeId, routeId, routeLabel, reason });

    // Without this, a route that ends the run before any agent answered leaves an empty reply.
    const ending = spec.endings?.get(routeId);
    if (ending && !state.lastOutput.trim()) {
      emit({
        type: "notice",
        level: ending === "unconnected" ? "warning" : "info",
        nodeId,
        message:
          ending === "unconnected"
            ? `The "${routeLabel}" route of "${data.label}" isn't connected to a next step, so the run ended without a reply.`
            : `The "${routeLabel}" route of "${data.label}" ended the run without a reply.`,
      });
    }
    emit({ type: "node_end", nodeId });
    return { routeChoice: { [nodeId]: routeId } };
  };
}


/** End node: only marks the run as finished on the canvas. */
export function createEndNode(nodeId: string, label: string) {
  return async (_state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "end", label });
    emit({ type: "node_end", nodeId });
    return {};
  };
}
