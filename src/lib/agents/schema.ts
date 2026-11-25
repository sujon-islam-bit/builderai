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
  /** Filter node: items that pass the conditions */
  kept: "kept",
  /** Filter node: items that do not pass */
  discarded: "discarded",
  /** Evaluation "Check If Evaluating": the run started from an evaluation */
  evaluationBranch: "evaluation",
  /** Evaluation "Check If Evaluating": an ordinary run */
  normalBranch: "normal",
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

/* — Google Sheets (connect-service wiring, 2026-11-26) —
   The first node that runs through the separate BuilderAI Connect
   service: the user's Google account is connected there (one connection
   covers the whole Google family), the tokens stay there, and this node
   only carries the spreadsheet + range it should work on. Calls travel
   builder-ai → connect /api/proxy → Google Sheets API. */

export const GOOGLESHEETS_OPERATIONS = ["readRows", "appendRow"] as const;

export const googleSheetsNodeDataSchema = z.object({
  ...noteFields,
  label,
  operation: z.enum(GOOGLESHEETS_OPERATIONS).default("readRows"),
  /** The spreadsheet's id (the long code in its Google Sheets URL) */
  spreadsheetId: z.string().max(500).default(""),
  /** Cell range in A1 notation, e.g. "Sheet1!A1:Z100" ({{templates}} allowed) */
  range: z.string().max(200).default("A1:Z100"),
  /** Append only: the new row as one line of comma-separated values */
  values: z.string().max(10_000).default(""),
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


/* — Data transformation batch (item 3, studied from n8n 2026-11-25) — */

export const FILTER_OPERATORS = [
  "exists", "not_exists", "empty", "not_empty",
  "equals", "not_equals", "contains", "not_contains",
  "starts_with", "not_starts_with", "ends_with", "not_ends_with",
  "regex", "not_regex",
  "gt", "lt", "gte", "lte",
  "is_true", "is_false",
  "len_equals", "len_not_equals", "len_gt", "len_lt", "len_gte", "len_lte",
] as const;
export type FilterOperator = (typeof FILTER_OPERATORS)[number];

export const filterConditionSchema = z.object({
  field: z.string().max(120).default(""),
  operator: z.enum(FILTER_OPERATORS).default("equals"),
  value: z.string().max(2000).default(""),
});
export type FilterCondition = z.infer<typeof filterConditionSchema>;

export const filterNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  conditions: z.array(filterConditionSchema).min(1).max(20),
  combinator: z.enum(["and", "or"]).default("and"),
  ignoreCase: z.boolean().default(true),
  convertTypes: z.boolean().default(false),
});
export type FilterNodeData = z.infer<typeof filterNodeDataSchema>;

export const limitNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  maxItems: z.number().int().min(1).max(100000).default(1),
  keep: z.enum(["first", "last"]).default("first"),
});
export type LimitNodeData = z.infer<typeof limitNodeDataSchema>;

export const dedupeNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  /** How items are compared (n8n's current-input operation) */
  compare: z.enum(["all", "except", "selected"]).default("all"),
  /** Comma-separated field names for "except" / "selected" */
  fields: z.string().max(500).default(""),
});
export type DedupeNodeData = z.infer<typeof dedupeNodeDataSchema>;

export const splitoutNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  /** The array field to split into one item per element */
  field: z.string().max(120).default(""),
  include: z.enum(["none", "all", "selected"]).default("none"),
  includeFields: z.string().max(500).default(""),
  destinationField: z.string().max(120).default(""),
  disableDotNotation: z.boolean().default(false),
});
export type SplitoutNodeData = z.infer<typeof splitoutNodeDataSchema>;

export const sortFieldSchema = z.object({
  field: z.string().max(120).default(""),
  order: z.enum(["asc", "desc"]).default("asc"),
});
export type SortField = z.infer<typeof sortFieldSchema>;

export const sortNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  mode: z.enum(["simple", "random", "code"]).default("simple"),
  fields: z.array(sortFieldSchema).max(10).default([]),
  /** Comparator code for "code" mode: runs with `a` and `b` items, must return a number */
  code: z.string().max(8000).default(""),
  disableDotNotation: z.boolean().default(false),
});
export type SortNodeData = z.infer<typeof sortNodeDataSchema>;

export const renameKeySchema = z.object({
  current: z.string().max(120).default(""),
  new: z.string().max(120).default(""),
});
export type RenameKey = z.infer<typeof renameKeySchema>;

export const renameRegexSchema = z.object({
  pattern: z.string().max(500).default(""),
  replace: z.string().max(200).default(""),
  caseInsensitive: z.boolean().default(false),
  maxDepth: z.number().int().min(-1).max(20).default(-1),
});
export type RenameRegex = z.infer<typeof renameRegexSchema>;

export const renamekeysNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  keys: z.array(renameKeySchema).max(30).default([]),
  regexes: z.array(renameRegexSchema).max(10).default([]),
});
export type RenamekeysNodeData = z.infer<typeof renamekeysNodeDataSchema>;

export const htmlValueSchema = z.object({
  key: z.string().max(120).default(""),
  selector: z.string().max(300).default(""),
  returnValue: z.enum(["text", "attribute", "html", "value"]).default("text"),
  attribute: z.string().max(120).default(""),
  returnArray: z.boolean().default(false),
});
export type HtmlValue = z.infer<typeof htmlValueSchema>;

export const htmlNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  operation: z.enum(["template", "extract", "table"]).default("template"),
  /** The HTML template (template operation; {{placeholders}} are filled from the run) */
  html: z.string().max(20000).default(""),
  /** Input field holding the HTML (extract operation) */
  sourceField: z.string().max(120).default("data"),
  values: z.array(htmlValueSchema).max(20).default([]),
  capitalizeHeaders: z.boolean().default(false),
  caption: z.string().max(300).default(""),
  trimValues: z.boolean().default(true),
});
export type HtmlNodeData = z.infer<typeof htmlNodeDataSchema>;

export const markdownNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  mode: z.enum(["htmlToMarkdown", "markdownToHtml"]).default("markdownToHtml"),
});
export type MarkdownNodeData = z.infer<typeof markdownNodeDataSchema>;

export const xmlNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  mode: z.enum(["xmlToJson", "jsonToXml"]).default("xmlToJson"),
  attributeKey: z.string().max(10).default("$"),
  charKey: z.string().max(10).default("_"),
  rootName: z.string().max(120).default("root"),
});
export type XmlNodeData = z.infer<typeof xmlNodeDataSchema>;

export const CRYPTO_HASH_TYPES = ["md5", "sha1", "sha256", "sha384", "sha512", "sha3-256", "sha3-384", "sha3-512"] as const;
export type CryptoHashType = (typeof CRYPTO_HASH_TYPES)[number];

export const cryptoNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  action: z.enum(["hash", "hmac", "generate", "encrypt", "decrypt"]).default("hash"),
  hashType: z.enum(CRYPTO_HASH_TYPES).default("sha256"),
  encoding: z.enum(["hex", "base64"]).default("hex"),
  /** HMAC key, or the passphrase for Encrypt / Decrypt */
  secret: z.string().max(2000).default(""),
  generateType: z.enum(["uuid", "ascii", "base64", "hex"]).default("uuid"),
  length: z.number().int().min(8).max(512).default(32),
});
export type CryptoNodeData = z.infer<typeof cryptoNodeDataSchema>;

/* — File blocks (clone item 3 Push B): a file travels through a run as a
     JSON descriptor text: {"__file":true,"name","mimeType","size","dataBase64"} — */

export const tofileNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  operation: z.enum(["csv", "json", "text", "html", "ics", "base64"]).default("csv"),
  fileName: z.string().max(200).default(""),
  delimiter: z.string().min(1).max(5).default(","),
  headerRow: z.boolean().default(true),
  formatJson: z.boolean().default(false),
  eventTitle: z.string().max(300).default(""),
  eventStart: z.string().max(60).default(""),
  eventEnd: z.string().max(60).default(""),
  eventLocation: z.string().max(300).default(""),
  eventDescription: z.string().max(2000).default(""),
});
export type TofileNodeData = z.infer<typeof tofileNodeDataSchema>;

export const fromfileNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  operation: z.enum(["csv", "json", "text", "xml", "html", "base64"]).default("csv"),
  delimiter: z.string().min(1).max(5).default(","),
  headerRow: z.boolean().default(true),
});
export type FromfileNodeData = z.infer<typeof fromfileNodeDataSchema>;

export const compressionNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  operation: z.enum(["compress", "decompress"]).default("compress"),
  format: z.enum(["zip", "gzip"]).default("zip"),
  fileName: z.string().max(200).default(""),
});
export type CompressionNodeData = z.infer<typeof compressionNodeDataSchema>;

export const editimageNodeDataSchema = z.object({
  ...noteFields,
  label,
  source: textSourceSchema.default("text"),
  varName: z.string().max(60).default(""),
  operation: z.enum(["resize", "crop", "rotate", "blur", "create", "getinfo"]).default("resize"),
  width: z.number().int().min(1).max(8000).default(500),
  height: z.number().int().min(1).max(8000).default(500),
  posX: z.number().int().min(0).max(8000).default(0),
  posY: z.number().int().min(0).max(8000).default(0),
  degrees: z.number().min(-360).max(360).default(90),
  blurRadius: z.number().int().min(1).max(100).default(5),
  bgColor: z.string().max(20).default("#ffffff"),
  outputFormat: z.enum(["png", "jpeg"]).default("png"),
});
export type EditimageNodeData = z.infer<typeof editimageNodeDataSchema>;

/* — Data Table block (clone item 4 remainder, 2026-11-25) —
   Reads and writes the user's own data tables (Overview → Data tables),
   like n8n's Data Table node: get / insert / update / delete rows, with an
   optional single-column equals filter. Values are {{templates}}. */
export const datatableNodeDataSchema = z.object({
  ...noteFields,
  label,
  /** The user's data table (DataTable row id); "" = not chosen yet */
  tableId: z.string().max(100).default(""),
  operation: z.enum(["get", "insert", "update", "delete"]).default("get"),
  /** Filter for get/update/delete: only rows whose column equals the value */
  filterColumn: z.string().max(120).default(""),
  filterValue: z.string().max(2000).default(""),
  /** Insert/Update values, one per line: column = value ({{templates}} ok) */
  valuesText: z.string().max(10_000).default(""),
  /** Get: the most rows to hand back */
  limit: z.number().int().min(1).max(1000).default(100),
});
export type DatatableNodeData = z.infer<typeof datatableNodeDataSchema>;

/* — Evaluation blocks (clone item 9, 2026-11-25) —
   n8n's evaluation pair: a trigger that feeds a test dataset (one of the
   user's data tables) through the workflow row by row, and an Evaluation
   block that logs inputs/outputs, scores quality with a metric, or routes
   on "is this an evaluation run?". Scores and logged values land in the
   editor's Evaluations tab, never in the dataset table. */
export const evaluationtriggerNodeDataSchema = z.object({
  ...noteFields,
  label,
  /** The data table holding the test dataset (DataTable row id) */
  tableId: z.string().max(100).default(""),
  /** Cap how many dataset rows one evaluation run processes */
  limitRows: z.boolean().default(false),
  maxRows: z.number().int().min(1).max(200).default(10),
});
export type EvaluationtriggerNodeData = z.infer<typeof evaluationtriggerNodeDataSchema>;

export const evaluationNodeDataSchema = z.object({
  ...noteFields,
  label,
  operation: z
    .enum(["setinputs", "setoutputs", "setmetrics", "checkevaluating"])
    .default("setoutputs"),
  /** Set Inputs / Set Outputs: "name = value" lines ({{templates}} ok) */
  valuesText: z.string().max(10_000).default(""),
  /** Set Metrics: which score to compute */
  metric: z
    .enum(["correctness", "helpfulness", "similarity", "categorization", "toolsused", "custom"])
    .default("correctness"),
  /** Set Metrics: the reference answer and the workflow's answer (templates) */
  expectedAnswer: z.string().max(4000).default(""),
  actualAnswer: z.string().max(4000).default("{{text}}"),
  /** Set Metrics (AI metrics): the judge prompt; {expected_answer} and
   * {actual_answer} are replaced before sending */
  prompt: z.string().max(8000).default(""),
  /** Set Metrics (AI metrics): the score's name in the results table */
  metricName: z.string().max(80).default(""),
  /** Set Metrics (Custom): "name = value" lines; values must be numbers */
  customMetricsText: z.string().max(10_000).default(""),
});
export type EvaluationNodeData = z.infer<typeof evaluationNodeDataSchema>;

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
  z.object({ ...nodeBase, type: z.literal("googlesheets"), data: googleSheetsNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("webhook"), data: webhookNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("form"), data: formNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("classifier"), data: textClassifierNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("extractor"), data: infoExtractorNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("summarizer"), data: summarizerNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("aggregate"), data: aggregateNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("filter"), data: filterNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("limit"), data: limitNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("dedupe"), data: dedupeNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("splitout"), data: splitoutNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("sort"), data: sortNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("renamekeys"), data: renamekeysNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("html"), data: htmlNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("markdown"), data: markdownNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("xml"), data: xmlNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("crypto"), data: cryptoNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("tofile"), data: tofileNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("fromfile"), data: fromfileNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("compression"), data: compressionNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("editimage"), data: editimageNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("datatable"), data: datatableNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("evaluationtrigger"), data: evaluationtriggerNodeDataSchema }),
  z.object({ ...nodeBase, type: z.literal("evaluation"), data: evaluationNodeDataSchema }),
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

export const stickyNoteColorSchema = z.enum(["yellow", "beige", "pink", "green", "blue", "lavender", "grey", "rainbow"]);

/** A sticky note on the canvas (n8n-style). Notes never run — they only document the workflow. */
export const stickyNoteSchema = z.object({
  id: z.string().min(1).max(200),
  x: z.number().min(-20000).max(20000),
  y: z.number().min(-20000).max(20000),
  w: z.number().min(60).max(4000),
  h: z.number().min(40).max(4000),
  color: stickyNoteColorSchema.default("yellow"),
  text: z.string().max(5000).default(""),
});

export const agentGraphSchema = z.object({
  version: z.literal(1),
  nodes: z.array(graphNodeSchema).max(100),
  edges: z.array(graphEdgeSchema).max(400),
  settings: graphSettingsSchema,
  notes: z.array(stickyNoteSchema).max(100).default([]),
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
export type GoogleSheetsNodeData = z.infer<typeof googleSheetsNodeDataSchema>;
export type WebhookNodeData = z.infer<typeof webhookNodeDataSchema>;
export type FormNodeData = z.infer<typeof formNodeDataSchema>;
export type GraphNode = z.infer<typeof graphNodeSchema>;
export type GraphEdge = z.infer<typeof graphEdgeSchema>;
export type GraphSettings = z.infer<typeof graphSettingsSchema>;
export type StickyNote = z.infer<typeof stickyNoteSchema>;
export type StickyNoteColor = z.infer<typeof stickyNoteColorSchema>;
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
  googlesheets: GoogleSheetsNodeData;
  webhook: WebhookNodeData;
  form: FormNodeData;
  classifier: TextClassifierNodeData;
  extractor: InfoExtractorNodeData;
  summarizer: SummarizerNodeData;
  aggregate: AggregateNodeData;
  filter: FilterNodeData;
  limit: LimitNodeData;
  dedupe: DedupeNodeData;
  splitout: SplitoutNodeData;
  sort: SortNodeData;
  renamekeys: RenamekeysNodeData;
  html: HtmlNodeData;
  markdown: MarkdownNodeData;
  xml: XmlNodeData;
  crypto: CryptoNodeData;
  tofile: TofileNodeData;
  fromfile: FromfileNodeData;
  compression: CompressionNodeData;
  editimage: EditimageNodeData;
  datatable: DatatableNodeData;
  evaluationtrigger: EvaluationtriggerNodeData;
  evaluation: EvaluationNodeData;
};

/**
 * Parse graph JSON coming from the database. Older or malformed rows fall
 * back to `null` so callers can show an error instead of crashing.
 */
export function parseAgentGraph(value: unknown): AgentGraph | null {
  const result = agentGraphSchema.safeParse(value);
  return result.success ? result.data : null;
}
