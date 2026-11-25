import "server-only";

import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { HANDLES, type EvaluationNodeData } from "@/lib/agents/schema";
import { DEFAULT_JUDGE_PROMPT } from "@/lib/evaluation-shared";
import type { EvaluationCollector, RunStateType, RunStateUpdate } from "../state";
import { emitter } from "./agent-node";
import { renderTemplate } from "./logic-nodes";

/**
 * Evaluation block (n8n clone, item 9): logs inputs and outputs, scores the
 * run's quality with a metric, or routes on whether this run is an
 * evaluation. Everything is recorded into the run's evaluation collector —
 * the Evaluations tab reads it from there; the dataset table itself is
 * never written to. In an ordinary run the logging/scoring operations are
 * no-ops (the text passes through untouched); "Check If Evaluating" still
 * routes, down its Normal branch.
 *
 * AI-judged metrics (Correctness / Helpfulness) are NOT scored here — the
 * block records what to judge and the evaluation runner scores it with the
 * run's model after the run ends, so the score can use the full output.
 */

function parsePairs(text: string, state: RunStateType): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    const at = trimmed.indexOf("=");
    if (at <= 0) continue;
    const name = trimmed.slice(0, at).trim();
    if (name) out[name] = renderTemplate(trimmed.slice(at + 1).trim(), state);
  }
  return out;
}

/** Character-level similarity, 0..1 (1 = identical): n8n's String Similarity. */
function stringSimilarity(a: string, b: string): number {
  const s = a.slice(0, 2000);
  const t = b.slice(0, 2000);
  if (s === t) return 1;
  if (!s.length || !t.length) return 0;
  let prev = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= s.length; i++) {
    const cur = [i];
    for (let j = 1; j <= t.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return Math.max(0, 1 - prev[t.length] / Math.max(s.length, t.length));
}

function patch(state: RunStateType, part: Partial<EvaluationCollector>): EvaluationCollector {
  return {
    active: state.evaluation.active,
    metrics: {},
    outputs: {},
    inputs: {},
    toolsUsed: false,
    ...part,
  };
}

export function createEvaluationNode(spec: { nodeId: string; data: EvaluationNodeData }) {
  const { nodeId, data } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "evaluation", label: data.label });
    const current = state.text || state.lastOutput || state.input;
    const done = (extra: RunStateUpdate = {}): RunStateUpdate => {
      emit({ type: "node_end", nodeId });
      return { outputs: { [nodeId]: current }, text: current, ...extra };
    };

    if (data.operation === "checkevaluating") {
      return done({
        branchChoice: {
          [nodeId]: state.evaluation.active ? HANDLES.evaluationBranch : HANDLES.normalBranch,
        },
      });
    }

    // Logging and scoring only happen inside an evaluation run.
    if (!state.evaluation.active) return done();

    if (data.operation === "setinputs") {
      return done({ evaluation: patch(state, { inputs: parsePairs(data.valuesText, state) }) });
    }
    if (data.operation === "setoutputs") {
      return done({ evaluation: patch(state, { outputs: parsePairs(data.valuesText, state) }) });
    }

    // setmetrics
    const expected = renderTemplate(data.expectedAnswer, state);
    const actual = renderTemplate(data.actualAnswer, state);
    if (data.metric === "categorization") {
      const score = expected.trim() === actual.trim() ? 1 : 0;
      return done({
        evaluation: patch(state, { metrics: { [data.metricName || "Categorization"]: score } }),
      });
    }
    if (data.metric === "similarity") {
      return done({
        evaluation: patch(state, {
          metrics: { [data.metricName || "String Similarity"]: stringSimilarity(expected, actual) },
        }),
      });
    }
    if (data.metric === "toolsused") {
      const used = Object.values(state.toolCalls).some((n) => n > 0);
      return done({
        evaluation: patch(state, { metrics: { [data.metricName || "Tools Used"]: used ? 1 : 0 } }),
      });
    }
    if (data.metric === "custom") {
      const metrics: Record<string, number> = {};
      for (const [name, value] of Object.entries(parsePairs(data.customMetricsText, state))) {
        const n = Number(value);
        if (!Number.isNaN(n)) metrics[name] = n;
      }
      return done({ evaluation: patch(state, { metrics }) });
    }
    // AI-judged metrics: record the judging job for the runner.
    return done({
      evaluation: patch(state, {
        aiMetric: {
          name: data.metricName || (data.metric === "correctness" ? "Correctness" : "Helpfulness"),
          metric: data.metric,
          expected,
          actual,
          prompt: data.prompt.trim() || DEFAULT_JUDGE_PROMPT,
        },
      }),
    });
  };
}
