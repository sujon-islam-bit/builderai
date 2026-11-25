import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { z } from "zod";
import {
  HANDLES,
  type InfoExtractorNodeData,
  type SummarizerNodeData,
  type TextClassifierNodeData,
} from "@/lib/agents/schema";
import { requestOptionsFor } from "../anthropic";
import type { RunEvent } from "../events";
import type { RunStateType, RunStateUpdate } from "../state";
import type { RuntimeContext } from "../types";
import { emitter } from "./agent-node";
import { renderTemplate, sourceText } from "./logic-nodes";

/**
 * AI utility blocks (n8n clone, item 2): Text Classifier, Information
 * Extractor and Summarize Text. Each makes ONE structured model call
 * through the same client the Agent and Router nodes use, so the panel
 * key / BYOK rules apply unchanged. The model is built into the node —
 * n8n wires a separate model sub-node; the fields and behaviour match,
 * the extra wiring does not (deliberate simplification, noted in the
 * goal log).
 */

type Emit = (event: RunEvent) => void;

/** One non-streaming model call; counts its tokens in the run like any other. */
async function completeOnce(
  ctx: RuntimeContext,
  nodeId: string,
  model: string,
  system: string,
  user: string,
  emit: Emit,
  maxTokens = 4096,
): Promise<string> {
  const response = await ctx.anthropic.beta.messages.create(
    {
      model,
      max_tokens: maxTokens,
      ...(system.trim() ? { system } : {}),
      messages: [{ role: "user", content: user }],
      output_config: { effort: "low" },
      ...requestOptionsFor(model),
    },
    { signal: ctx.signal },
  );
  const { usage } = response;
  emit({
    type: "usage",
    nodeId,
    model: response.model,
    inputTokens: usage.input_tokens + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
    outputTokens: usage.output_tokens,
  });
  return response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Models love wrapping JSON in prose or fences; take the outermost object.
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/** The text a node works on: its template when set, else the source text. */
function nodeText(state: RunStateType, data: { source: "text" | "input" | "last_output" | "var"; varName: string; text: string }): string {
  return data.text.trim() ? renderTemplate(data.text, state) : sourceText(state, data.source, data.varName);
}

/* — Text Classifier — */

const classifierReply = z.object({
  category: z.string().optional(),
  categories: z.array(z.string()).optional(),
  confidence: z.number().optional(),
  scores: z.record(z.string(), z.number()).optional(),
});

export function createClassifierNode(spec: { nodeId: string; data: TextClassifierNodeData; ctx: RuntimeContext }) {
  const { nodeId, data, ctx } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "classifier", label: data.label });

    const text = nodeText(state, data);
    const categoryList = data.categories.map((c) => c.label).join(", ");
    const categoryDetail = data.categories
      .map((c) => `- "${c.label}"${c.description.trim() ? `: ${c.description.trim()}` : ""}`)
      .join("\n");
    const system = (
      data.systemPromptTemplate.trim() ||
      "Please classify the text provided by the user into one of the following categories: {categories}, and use the provided formatting instructions below. Don't explain, and only output the json."
    ).replace("{categories}", categoryList);
    const contract = data.allowMultiple
      ? `Reply with ONLY this JSON: {"categories": ["<category>", ...]}${data.includeConfidence ? ' plus "scores": {"<category>": 0.0-1.0}' : ""} using the exact category names. If nothing fits, reply {"categories": []}.`
      : `Reply with ONLY this JSON: {"category": "<category>"}${data.includeConfidence ? ' plus "confidence": 0.0-1.0' : ""} using the exact category name. If nothing fits, reply {"category": ""}.`;
    const user = `${contract}\n\nCategories:\n${categoryDetail}\n\n<text>\n${text}\n</text>`;

    let raw = await completeOnce(ctx, nodeId, data.model, system, user, emit);
    let parsed = classifierReply.safeParse(safeJson(raw));
    if (!parsed.success && data.autoFix) {
      // Auto-fixing (n8n's option): one repair pass asking for valid JSON only.
      raw = await completeOnce(
        ctx,
        nodeId,
        data.model,
        "You fix malformed JSON. Reply with ONLY the corrected JSON object, nothing else.",
        `Contract: ${contract}\n\nBroken reply:\n${raw}`,
        emit,
      );
      parsed = classifierReply.safeParse(safeJson(raw));
    }

    const wanted = parsed.success
      ? (data.allowMultiple ? (parsed.data.categories ?? []) : parsed.data.category ? [parsed.data.category] : [])
      : [];
    const matched = data.categories.filter((c) => wanted.some((w) => w.trim().toLowerCase() === c.label.trim().toLowerCase()));
    const first = matched[0];

    let handle: string;
    if (first) {
      handle = first.id;
      emit({ type: "route", nodeId, routeId: handle, routeLabel: first.label });
    } else {
      handle = HANDLES.other;
      emit({ type: "route", nodeId, routeId: handle, routeLabel: "Other" });
      if (data.whenNoMatch === "discard") {
        emit({
          type: "notice",
          level: "info",
          nodeId,
          message: `No category matched in "${data.label}", so this path ends here (When No Clear Match = Discard).`,
        });
      }
    }

    const output = JSON.stringify(
      data.allowMultiple
        ? { categories: matched.map((c) => c.label), ...(data.includeConfidence && parsed.success ? { scores: parsed.data.scores ?? {} } : {}) }
        : {
            category: first?.label ?? "",
            ...(data.includeConfidence && parsed.success ? { confidence: parsed.data.confidence ?? null } : {}),
          },
    );
    emit({ type: "node_end", nodeId });
    return {
      branchChoice: { [nodeId]: handle },
      outputs: { [nodeId]: output },
      text: output,
      lastOutput: output,
    };
  };
}

/* — Information Extractor — */

function attributeSpec(data: InfoExtractorNodeData): { specText: string; names: string[] } {
  if (data.schemaType === "jsonExample") {
    const example = safeJson(data.exampleJson);
    const names = example && typeof example === "object" && !Array.isArray(example) ? Object.keys(example) : [];
    return {
      specText: `Extract the same fields as this JSON example (same names and value types):\n${data.exampleJson.trim()}`,
      names,
    };
  }
  if (data.schemaType === "jsonSchema") {
    let names: string[] = [];
    const schema = safeJson(data.jsonSchemaText) as { properties?: Record<string, unknown> } | null;
    if (schema?.properties) names = Object.keys(schema.properties);
    return { specText: `Extract fields following this JSON Schema:\n${data.jsonSchemaText.trim()}`, names };
  }
  return {
    specText: data.attributes
      .map((a) => `- "${a.name}" (${a.type}${a.required ? ", required" : ""})${a.description.trim() ? `: ${a.description.trim()}` : ""}`)
      .join("\n"),
    names: data.attributes.map((a) => a.name),
  };
}

export function createExtractorNode(spec: { nodeId: string; data: InfoExtractorNodeData; ctx: RuntimeContext }) {
  const { nodeId, data, ctx } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "extractor", label: data.label });

    const text = nodeText(state, data);
    const { specText, names } = attributeSpec(data);
    const system =
      data.systemPromptTemplate.trim() ||
      "You are an expert extraction algorithm. Only extract relevant information from the text. If you do not know the value of an attribute asked to extract, you may omit the attribute's value.";
    const user = `Extract these attributes:\n${specText}\n\nReply with ONLY a JSON object using those attribute names — no prose, no code fences.\n\n<text>\n${text}\n</text>`;

    const raw = await completeOnce(ctx, nodeId, data.model, system, user, emit);
    const parsedJson = safeJson(raw);
    let output: string;
    if (parsedJson && typeof parsedJson === "object" && !Array.isArray(parsedJson)) {
      // Keep only the asked-for attributes when we know their names.
      const obj = parsedJson as Record<string, unknown>;
      const kept = names.length > 0 ? Object.fromEntries(Object.entries(obj).filter(([k]) => names.includes(k))) : obj;
      output = JSON.stringify(kept);
    } else {
      emit({
        type: "notice",
        level: "warning",
        nodeId,
        message: `"${data.label}" did not get valid JSON back from the model; passing its raw reply on.`,
      });
      output = raw;
    }
    emit({ type: "node_end", nodeId });
    return { outputs: { [nodeId]: output }, text: output, lastOutput: output };
  };
}

/* — Summarize Text (Summarization Chain) — */

const LENGTH_GUIDANCE: Record<SummarizerNodeData["length"], string> = {
  short: "Keep it very brief: 1-2 sentences with only the essential point.",
  medium: "Write a short paragraph (about 3-5 sentences) covering the main points.",
  detailed: "Write a thorough summary covering all key points, names, numbers and conclusions, in a few short paragraphs.",
};

export function createSummarizerNode(spec: { nodeId: string; data: SummarizerNodeData; ctx: RuntimeContext }) {
  const { nodeId, data, ctx } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "summarizer", label: data.label });

    const text = nodeText(state, data);
    const system =
      "You are a summarization assistant inside an AI workflow. Summarize the user's text faithfully — never invent facts, names or numbers that are not in the text. Reply with ONLY the summary." +
      (data.instructions.trim() ? `\n\nAdditional instructions: ${data.instructions.trim()}` : "");
    const user = `${LENGTH_GUIDANCE[data.length]}\n\n<text>\n${text}\n</text>`;
    const output = await completeOnce(ctx, nodeId, data.model, system, user, emit, 8192);
    emit({ type: "node_end", nodeId });
    return { outputs: { [nodeId]: output }, text: output, lastOutput: output };
  };
}
