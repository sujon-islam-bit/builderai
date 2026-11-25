import { z } from "zod";
import { EFFORT_LEVELS } from "./models";

/**
 * The agent graph is the single source of truth for an agent.
 *
 * It is what React Flow renders on the canvas, what we store as JSON in the
 * `agent.graph` column, and what the runtime compiles into a LangGraph
 * StateGraph on every run. Keeping one Zod schema for all three means the
 * server can always trust (and re-validate) what the client sends.
 */

/** Handle ids used by the custom React Flow nodes. */
export const HANDLES = {
  /** Flow input on every node except Start */
  in: "in",
  /** Flow output on Start and Agent nodes */
  out: "out",
  /** Agent -> Tool attachment handle */
  tools: "tools",
  /** Router fallback branch */
  defaultRoute: "default",
  /** If node: condition matched */
  trueBranch: "true",
  /** If node: condition did not match */
  falseBranch: "false",
  /** Loop node: run the body once per item */
  loopBody: "loop",
  /** Loop node: all items done, continue here */
  loopDone: "done",
  /** Approval node: the run was approved in the Inbox */
  approved: "approved",
  /** Approval node: the run was rejected in the Inbox */
  rejected: "rejected",
  /** Text Classifier: no category matched and the 'Other' branch is on */
  other: "other",
} as const;

const label = z.string().trim().min(1, "Label is required").max(80);
const position = z.object({ x: z.number(), y: z.number() });

/** Notes live on every node kind (the node settings panel's Settings tab). */
const noteFields = {
  notes: z.string().max(2000).optional(),
  displayNote: z.boolean().optional(),
};

export const startNodeDataSchema = z.object({
  ...noteFields,
  label,
  /** Shown in the test chat before the first message */
  welcomeMessage: z.string().max(500).default(""),
});

export const WEBHOOK_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

export const webhookNodeDataSchema = z.object({
  ...noteFields,
  label,
  /** HTTP method the public webhook URL answers to */
  method: z.enum(WEBHOOK_METHODS).default("POST"),
});

export const formNodeDataSchema = z.object({
  ...noteFields,
  label,
  /** Heading shown on the public form page */
  title: z.string().max(200).default(""),
  /** One field label per line (max 8). A label ending in * is required. */
  fieldsText: z.string().max(1000).default(""),
});

export const agentNodeDataSchema = z.object({
  ...noteFields,
  label,
  model: z.string().min(1),
  systemPrompt: z.string().max(20_000),
  effort: z.enum(EFFORT_LEVELS),
  maxTokens: z.number().int().min(1024).max(128_000),
  /** Keep conversation history between turns */
  memory: z.boolean(),
  /** Stream a summary of the model's reasoning into the chat */
  showThinking: z.boolean(),
  /** Safety limit: tool calls this agent may make per run */
  maxToolCalls: z.number().int().min(0).max(50),
});

export const toolNodeDataSchema = z.object({
  ...noteFields,
  label,
  /** Key into the tool catalog (src/lib/tools/catalog.ts) */
  toolId: z.string().min(1),
  /** The function name Claude sees. Must be unique per agent. */
  name: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/, "Use letters, numbers, _ or - (max 64 chars)"),
  description: z.string().max(4000),
  config: z.record(z.string(), z.unknown()),
});

export const routeSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,40}$/),
  label: z.string().trim().min(1).max(60),
  /** LLM mode: explains when to pick this route */
  description: z.string().max(1000),
  /** Keyword mode: case-insensitive substrings that select this route */
  keywords: z.array(z.string().max(100)).max(50),
});

export const routerNodeDataSchema = z.object({
  ...noteFields,
  label,
  /** `llm` asks Claude to classify; `keyword` does simple substring matching */
  mode: z.enum(["llm", "keyword"]),
  model: z.string().min(1),
  /** What the router inspects */
  input: z.enum(["user_message", "last_output"]),
  /** Extra guidance for the LLM classifier */
  instructions: z.string().max(4000),
  routes: z.array(routeSchema).min(1).max(8),
});

export const endNodeDataSchema = z.object({ label, ...noteFields });

/* — Logic blocks (customization Batch 1, 2026-11-25) —
   Plain-data steps that run without an AI call. They work on the run's
   "working text" (starting as the user's message, then whatever the last
   step produced) plus named variables set by the Set block. Templates in
   Set/Code values can read {{input}}, {{text}}, {{lastOutput}} and
   {{variableName}}. */

export const conditionOperatorSchema = z.enum([
  "contains",
  "not_contains",
  "equals",
  "not_equals",
  "starts_with",
  "ends_with",
  "is_empty",
  "is_not_empty",
  "greater_than",
  "less_than",
]);
export type ConditionOperator = z.infer<typeof conditionOperatorSchema>;

/** Where a condition or loop reads its text from. */
export const textSourceSchema = z.enum(["text", "input", "last_output", "var"]);
export type TextSource = z.infer<typeof textSourceSchema>;

export const ifNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  /** Used when source is "var" */
  varName: z.string().max(60).default(""),
  operator: conditionOperatorSchema.default("contains"),
  value: z.string().max(2000).default(""),
});

export const switchCaseSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,40}$/),
  label: z.string().trim().min(1).max(60),
  operator: conditionOperatorSchema.default("contains"),
  value: z.string().max(2000).default(""),
});

export const switchNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  cases: z.array(switchCaseSchema).min(1).max(8),
});

export const setFieldSchema = z.object({
  name: z
    .string()
    .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/, "Start with a letter or _, then letters, numbers or _")
    .max(60),
  value: z.string().max(4000).default(""),
});

export const setNodeDataSchema = z.object({
  ...noteFields,
  label,
  fields: z.array(setFieldSchema).min(1).max(10),
  /** When set, the working text becomes this (templates allowed) */
  outputTemplate: z.string().max(4000).default(""),
});

export const codeNodeDataSchema = z.object({
  ...noteFields,
  label,
  /** JavaScript run in a small sandbox: `input`, `text`, `vars` are available; return the new text. */
  code: z.string().max(20_000).default(""),
});

export const waitNodeDataSchema = z.object({
  ...noteFields,
  label,
  seconds: z.number().int().min(1).max(120).default(5),
});

export const loopNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: z.enum(["text", "input", "last_output"]).default("text"),
  /** Safety cap: at most this many lines are processed */
  maxItems: z.number().int().min(1).max(10).default(10),
});

export const datetimeNodeDataSchema = z.object({
  ...noteFields,
  label,
  operation: z.enum(["now", "format", "add", "subtract"]).default("now"),
  amount: z.number().int().min(0).max(100_000).default(0),
  unit: z.enum(["minutes", "hours", "days", "weeks", "months"]).default("days"),
  format: z.enum(["iso", "date", "time", "datetime", "readable"]).default("readable"),
});

export const mergeNodeDataSchema = z.object({ label, ...noteFields });

export const noopNodeDataSchema = z.object({ label, ...noteFields });

export const stopNodeDataSchema = z.object({
  ...noteFields,
  label,
  /** Shown as the run's final text (and as the error when failRun is on) */
  message: z.string().max(1000).default(""),
  /** true: the run is recorded as failed; false: it ends as a success */
  failRun: z.boolean().default(true),
});

/* — Human approval (customization, 2026-11-25) —
   Pauses the run and waits in the user's Inbox until someone approves or
   rejects it there. The run then continues down the matching output. */

export const approvalNodeDataSchema = z.object({
  ...noteFields,
  label,
  /** The question shown in the Inbox ("Send this email?") */
  message: z.string().max(1000).default(""),
});

/* — Gmail (integrations clone, 2026-11-25; structure from the live n8n
   study, hidden_files/n8n-gmail-study-2026-11-25.md) —
   One node kind for the whole Gmail app: Resource + Operation, exactly
   like n8n's node. Sending operations park the run for approval first
   (Sujon's approval-before-send rule). */

export const GMAIL_OPERATIONS = [
  "send",
  "get",
  "getMany",
  "reply",
  "markAsRead",
  "markAsUnread",
  "delete",
  "labelGetMany",
  "labelCreate",
  "draftCreate",
  "threadGetMany",
] as const;

export const gmailNodeDataSchema = z.object({
  ...noteFields,
  label,
  /** The connected Gmail credential (Credential row id); "" = not chosen */
  credentialId: z.string().max(100).default(""),
  resource: z.enum(["message", "label", "draft", "thread"]).default("message"),
  operation: z.enum(GMAIL_OPERATIONS).default("send"),
  /** Message fields ({{templates}} resolve against the run's data) */
  to: z.string().max(2000).default(""),
  subject: z.string().max(2000).default(""),
  emailType: z.enum(["text", "html"]).default("text"),
  message: z.string().max(50_000).default(""),
  /** Send options (n8n's "Add option" list, the useful subset) */
  cc: z.string().max(2000).default(""),
  bcc: z.string().max(2000).default(""),
  senderName: z.string().max(200).default(""),
  /** For Get / Reply / Mark / Delete: the Gmail message id (or {{template}}) */
  messageId: z.string().max(500).default(""),
  /** Label name for Label → Create */
  labelName: z.string().max(200).default(""),
  /** Get Many: how many messages to fetch (1–50) */
  limit: z.number().int().min(1).max(50).default(10),
  /** Get Many filter: Gmail search query, e.g. "from:boss@co.com is:unread" */
  search: z.string().max(500).default(""),
});

/* — AI utility blocks + data Summarize (n8n clone, item 2, 2026-11-25) —
   Studied click-by-click in n8n (see the goal workspace study file). The
   Classifier and Extractor call the workspace model with a structured-JSON
   contract, like the Router does; the model is built into the node (n8n
   attaches a separate model sub-node — ours keeps the same fields and
   behaviour without the extra wiring). Summarize (data) is pure data
   work over JSON items, no model call. */

export const classifierCategorySchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,40}$/),
  label: z.string().trim().min(1).max(60),
  description: z.string().max(500).default(""),
});
export type ClassifierCategory = z.infer<typeof classifierCategorySchema>;

export const textClassifierNodeDataSchema = z.object({
  ...noteFields,
  label,
  model: z.string().min(1),
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  /** Optional template for the text to classify; empty = the source text */
  text: z.string().max(8000).default(""),
  categories: z.array(classifierCategorySchema).min(1).max(12),
  allowMultiple: z.boolean().default(false),
  /** discard: an unmatched text ends the run; other: it takes the Other branch */
  whenNoMatch: z.enum(["discard", "other"]).default("discard"),
  includeConfidence: z.boolean().default(false),
  systemPromptTemplate: z.string().max(4000).default(""),
  autoFix: z.boolean().default(true),
});
export type TextClassifierNodeData = z.infer<typeof textClassifierNodeDataSchema>;

export const extractorAttributeSchema = z.object({
  name: z
    .string()
    .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/, "Start with a letter or _, then letters, numbers or _")
    .max(60),
  type: z.enum(["string", "number", "boolean", "date"]).default("string"),
  description: z.string().max(500).default(""),
  required: z.boolean().default(false),
});
export type ExtractorAttribute = z.infer<typeof extractorAttributeSchema>;

export const infoExtractorNodeDataSchema = z.object({
  ...noteFields,
  label,
  model: z.string().min(1),
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  text: z.string().max(8000).default(""),
  schemaType: z.enum(["descriptions", "jsonExample", "jsonSchema"]).default("descriptions"),
  attributes: z.array(extractorAttributeSchema).max(20).default([]),
  exampleJson: z.string().max(8000).default(""),
  jsonSchemaText: z.string().max(8000).default(""),
  systemPromptTemplate: z.string().max(4000).default(""),
});
export type InfoExtractorNodeData = z.infer<typeof infoExtractorNodeDataSchema>;

export const summarizerNodeDataSchema = z.object({
  ...noteFields,
  label,
  model: z.string().min(1),
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  text: z.string().max(8000).default(""),
  /** How thorough the summary should be */
  length: z.enum(["short", "medium", "detailed"]).default("medium"),
  /** Extra guidance for the summarizer (tone, focus, language) */
  instructions: z.string().max(2000).default(""),
});
export type SummarizerNodeData = z.infer<typeof summarizerNodeDataSchema>;

export const AGGREGATIONS = ["append", "average", "concatenate", "count", "countUnique", "max", "min", "sum"] as const;
export type Aggregation = (typeof AGGREGATIONS)[number];

export const aggregateFieldSchema = z.object({
  aggregation: z.enum(AGGREGATIONS).default("count"),
  field: z.string().max(120).default(""),
  includeEmpty: z.boolean().default(false),
});
export type AggregateField = z.infer<typeof aggregateFieldSchema>;

export const aggregateNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  fields: z.array(aggregateFieldSchema).min(1).max(10),
  /** Comma-separated field names to group by; empty = one single group */
  splitBy: z.string().max(300).default(""),
  outputFormat: z.enum(["separate", "single"]).default("separate"),
  ignoreInvalid: z.boolean().default(false),
  disableDotNotation: z.boolean().default(false),
});
export type AggregateNodeData = z.infer<typeof aggregateNodeDataSchema>;

const nodeBase = { id: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/, "Invalid node id"), position };

export const graphNodeSchema = z.discriminatedUnion("type", [
  z.object({ ...nodeBase, type: z.literal("start"), data: startNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("agent"), data: agentNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("tool"), data: toolNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("router"), data: routerNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("end"), data: endNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("if"), data: ifNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("switch"), data: switchNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("set"), data: setNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("code"), data: codeNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("wait"), data: waitNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("loop"), data: loopNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("datetime"), data: datetimeNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("merge"), data: mergeNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("noop"), data: noopNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("stop"), data: stopNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("approval"), data: approvalNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("gmail"), data: gmailNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("webhook"), data: webhookNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("form"), data: formNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("classifier"), data: textClassifierNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("extractor"), data: infoExtractorNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("summarizer"), data: summarizerNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("aggregate"), data: aggregateNodeDataSchema }),
]);

export const graphEdgeSchema = z.object({
  id: z.string().min(1).max(200),
  source: z.string().min(1),
  target: z.string().min(1),
  sourceHandle: z.string().nullish(),
  targetHandle: z.string().nullish(),
});

export const graphSettingsSchema = z.object({
  /** LangGraph recursion limit: max super-steps per run (stops infinite loops) */
  recursionLimit: z.number().int().min(5).max(150),
});

export const agentGraphSchema = z.object({
  version: z.literal(1),
  nodes: z.array(graphNodeSchema).max(100),
  edges: z.array(graphEdgeSchema).max(400),
  settings: graphSettingsSchema,
});

export type StartNodeData = z.infer<typeof startNodeDataSchema>;
export type AgentNodeData = z.infer<typeof agentNodeDataSchema>;
export type ToolNodeData = z.infer<typeof toolNodeDataSchema>;
export type RouterNodeData = z.infer<typeof routerNodeDataSchema>;
export type RouterRoute = z.infer<typeof routeSchema>;
export type EndNodeData = z.infer<typeof endNodeDataSchema>;
export type IfNodeData = z.infer<typeof ifNodeDataSchema>;
export type SwitchNodeData = z.infer<typeof switchNodeDataSchema>;
export type SwitchCase = z.infer<typeof switchCaseSchema>;
export type SetNodeData = z.infer<typeof setNodeDataSchema>;
export type SetField = z.infer<typeof setFieldSchema>;
export type CodeNodeData = z.infer<typeof codeNodeDataSchema>;
export type WaitNodeData = z.infer<typeof waitNodeDataSchema>;
export type LoopNodeData = z.infer<typeof loopNodeDataSchema>;
export type DatetimeNodeData = z.infer<typeof datetimeNodeDataSchema>;
export type MergeNodeData = z.infer<typeof mergeNodeDataSchema>;
export type NoopNodeData = z.infer<typeof noopNodeDataSchema>;
export type StopNodeData = z.infer<typeof stopNodeDataSchema>;
export type ApprovalNodeData = z.infer<typeof approvalNodeDataSchema>;
export type GmailNodeData = z.infer<typeof gmailNodeDataSchema>;
export type WebhookNodeData = z.infer<typeof webhookNodeDataSchema>;
export type FormNodeData = z.infer<typeof formNodeDataSchema>;
export type GraphNode = z.infer<typeof graphNodeSchema>;
export type GraphEdge = z.infer<typeof graphEdgeSchema>;
export type GraphSettings = z.infer<typeof graphSettingsSchema>;
export type AgentGraph = z.infer<typeof agentGraphSchema>;
export type NodeKind = GraphNode["type"];

export type NodeDataByKind = {
  start: StartNodeData;
  agent: AgentNodeData;
  tool: ToolNodeData;
  router: RouterNodeData;
  end: EndNodeData;
  if: IfNodeData;
  switch: SwitchNodeData;
  set: SetNodeData;
  code: CodeNodeData;
  wait: WaitNodeData;
  loop: LoopNodeData;
  datetime: DatetimeNodeData;
  merge: MergeNodeData;
  noop: NoopNodeData;
  stop: StopNodeData;
  approval: ApprovalNodeData;
  gmail: GmailNodeData;
  webhook: WebhookNodeData;
  form: FormNodeData;
  classifier: TextClassifierNodeData;
  extractor: InfoExtractorNodeData;
  summarizer: SummarizerNodeData;
  aggregate: AggregateNodeData;
};

/**
 * Parse graph JSON coming from the database. Older or malformed rows fall
 * back to `null` so callers can show an error instead of crashing.
 */
export function parseAgentGraph(value: unknown): AgentGraph | null {
  const result = agentGraphSchema.safeParse(value);
  return result.success ? result.data : null;
}
