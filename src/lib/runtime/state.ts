import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import { Annotation } from "@langchain/langgraph";

type Thread = Anthropic.Beta.BetaMessageParam[];

/** Shallow-merge reducer for `Record<nodeId, value>` channels. */
function merge<T>(left: Record<string, T>, right: Record<string, T>): Record<string, T> {
  return { ...left, ...right };
}

/**
 * The LangGraph state shared by every node during one run.
 *
 * Each channel has a reducer that decides how a node's partial update is
 * merged in. Most channels are keyed by canvas node id, so several agents
 * can live in the same graph without stepping on each other.
 */
export const RunState = Annotation.Root({
  /** The user's message for this turn */
  input: Annotation<string>(),

  /** Claude message thread per agent node (history + this run's turns) */
  threads: Annotation<Record<string, Thread>>({ reducer: merge, default: () => ({}) }),

  /** Set by a tools node: "the agent should continue from the tool results" */
  awaitingModel: Annotation<Record<string, boolean>>({ reducer: merge, default: () => ({}) }),

  /** Set by an agent node: "my last response requested client tools" */
  pendingToolUse: Annotation<Record<string, boolean>>({ reducer: merge, default: () => ({}) }),

  /** Tool calls made per agent this run (summed) */
  toolCalls: Annotation<Record<string, number>>({
    reducer: (left, right) => {
      const next = { ...left };
      for (const [key, value] of Object.entries(right)) next[key] = (next[key] ?? 0) + value;
      return next;
    },
    default: () => ({}),
  }),

  /** Route handle chosen by each router node */
  routeChoice: Annotation<Record<string, string>>({ reducer: merge, default: () => ({}) }),

  /** Final text produced by each agent */
  outputs: Annotation<Record<string, string>>({ reducer: merge, default: () => ({}) }),

  /** The most recent agent's final text (what the next step and the user see) */
  lastOutput: Annotation<string>({ reducer: (_, next) => next, default: () => "" }),
  lastAgentId: Annotation<string | null>({ reducer: (_, next) => next, default: () => null }),

  /* — Logic blocks (Batch 1) — */

  /** The working text logic blocks read and rewrite. Empty = not set yet;
   * readers fall back to the run's input. Agent steps read this as their
   * message when a logic block set it. */
  text: Annotation<string>({ reducer: (_, next) => next, default: () => "" }),

  /** Named values set by Set blocks, readable via {{name}} templates */
  vars: Annotation<Record<string, string>>({ reducer: merge, default: () => ({}) }),

  /** The user's saved Variables (n8n-style), loaded at run start and
   * readable via {{$vars.key}} templates in every node's text fields. */
  userVars: Annotation<Record<string, string>>({
    reducer: (_, next) => next,
    default: () => ({}),
  }),

  /** Branch handle chosen by each If / Switch / Loop node */
  branchChoice: Annotation<Record<string, string>>({ reducer: merge, default: () => ({}) }),

  /** Loop progress per loop node: the items and which one is current */
  loopState: Annotation<Record<string, { items: string[]; index: number }>>({
    reducer: merge,
    default: () => ({}),
  }),

  /** Set by a Stop block: the run ends here, with this outcome */
  halted: Annotation<{ nodeId: string; message: string; fail: boolean } | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),

  /** Set by a Human Approval block: the run pauses here and waits in the
   * user's Inbox. The caller saves a state snapshot; deciding the approval
   * resumes the run from this node's chosen output. */
  approval: Annotation<{ nodeId: string; label: string; question: string } | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),

  /** Evaluation collector (item 9): Evaluation blocks log inputs, outputs
   * and metric scores here; the evaluation runner reads it after each
   * dataset row's run. `active` is seeded by the runner (via the run's
   * initial state) — ordinary runs leave it false and the blocks no-op. */
  evaluation: Annotation<EvaluationCollector>({
    reducer: (left, right) => ({
      active: left.active || right.active,
      metrics: { ...left.metrics, ...right.metrics },
      outputs: { ...left.outputs, ...right.outputs },
      inputs: { ...left.inputs, ...right.inputs },
      aiMetric: right.aiMetric ?? left.aiMetric,
      toolsUsed: left.toolsUsed || right.toolsUsed,
    }),
    default: () => ({ active: false, metrics: {}, outputs: {}, inputs: {}, toolsUsed: false }),
  }),
});

/** What one run collected for the Evaluations tab. */
export interface EvaluationCollector {
  active: boolean;
  metrics: Record<string, number>;
  outputs: Record<string, string>;
  inputs: Record<string, string>;
  /** An AI-judged metric waiting for the runner to score after the run */
  aiMetric?: {
    name: string;
    metric: "correctness" | "helpfulness";
    expected: string;
    actual: string;
    prompt: string;
  };
  /** Any tool block ran during this run (the "Tools Used" metric) */
  toolsUsed: boolean;
}

export type RunStateType = typeof RunState.State;
export type RunStateUpdate = typeof RunState.Update;
