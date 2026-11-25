import { getToolCatalogEntry } from "@/lib/tools/catalog";
import { DEFAULT_MODEL } from "./models";
import type {
  AgentGraph,
  AgentNodeData,
  ApprovalNodeData,
  CodeNodeData,
  DatetimeNodeData,
  EndNodeData,
  FormNodeData,
  GmailNodeData,
  GraphEdge,
  GraphNode,
  IfNodeData,
  LoopNodeData,
  MergeNodeData,
  NodeKind,
  NoopNodeData,
  RouterNodeData,
  SetNodeData,
  StartNodeData,
  StopNodeData,
  SwitchNodeData,
  ToolNodeData,
  AggregateNodeData,
  InfoExtractorNodeData,
  SummarizerNodeData,
  TextClassifierNodeData,
  WaitNodeData,
  WebhookNodeData,
} from "./schema";
import { HANDLES } from "./schema";

/** Default settings for a brand-new agent node. */
export function defaultAgentData(overrides: Partial<AgentNodeData> = {}): AgentNodeData {
  return {
    label: "Agent",
    model: DEFAULT_MODEL,
    systemPrompt: "You are a helpful, concise assistant.",
    effort: "medium",
    maxTokens: 16000,
    memory: true,
    showThinking: false,
    maxToolCalls: 8,
    ...overrides,
  };
}

export function defaultToolData(toolId: string, overrides: Partial<ToolNodeData> = {}): ToolNodeData {
  const entry = getToolCatalogEntry(toolId);
  return {
    label: entry?.label ?? "Tool",
    toolId,
    name: entry?.defaultName ?? toolId,
    description: entry?.defaultDescription ?? "",
    config: structuredClone(entry?.defaultConfig ?? {}),
    ...overrides,
  };
}

export function defaultRouterData(overrides: Partial<RouterNodeData> = {}): RouterNodeData {
  return {
    label: "Router",
    mode: "llm",
    model: DEFAULT_MODEL,
    input: "user_message",
    instructions: "",
    routes: [
      { id: "route_a", label: "Route A", description: "", keywords: [] },
      { id: "route_b", label: "Route B", description: "", keywords: [] },
    ],
    ...overrides,
  };
}

export function defaultStartData(overrides: Partial<StartNodeData> = {}): StartNodeData {
  return { label: "Start", welcomeMessage: "", ...overrides };
}

export function defaultEndData(overrides: Partial<EndNodeData> = {}): EndNodeData {
  return { label: "End", ...overrides };
}

/* — Logic blocks (Batch 1) — */

export function defaultIfData(overrides: Partial<IfNodeData> = {}): IfNodeData {
  return { label: "If", source: "text", varName: "", operator: "contains", value: "", ...overrides };
}

export function defaultSwitchData(overrides: Partial<SwitchNodeData> = {}): SwitchNodeData {
  return {
    label: "Switch",
    source: "text",
    varName: "",
    cases: [
      { id: "case_a", label: "Case A", operator: "contains", value: "" },
      { id: "case_b", label: "Case B", operator: "contains", value: "" },
    ],
    ...overrides,
  };
}

export function defaultSetData(overrides: Partial<SetNodeData> = {}): SetNodeData {
  return { label: "Set", fields: [{ name: "result", value: "{{text}}" }], outputTemplate: "", ...overrides };
}

export function defaultCodeData(overrides: Partial<CodeNodeData> = {}): CodeNodeData {
  return {
    label: "Code",
    code: "// Available: input, text, lastOutput, vars\n// Return the new text for the next step.\nreturn text.toUpperCase();",
    ...overrides,
  };
}

export function defaultWaitData(overrides: Partial<WaitNodeData> = {}): WaitNodeData {
  return { label: "Wait", seconds: 5, ...overrides };
}

export function defaultLoopData(overrides: Partial<LoopNodeData> = {}): LoopNodeData {
  return { label: "Loop", source: "text", maxItems: 10, ...overrides };
}

export function defaultDatetimeData(overrides: Partial<DatetimeNodeData> = {}): DatetimeNodeData {
  return { label: "Date & Time", operation: "now", amount: 0, unit: "days", format: "readable", ...overrides };
}

export function defaultMergeData(overrides: Partial<MergeNodeData> = {}): MergeNodeData {
  return { label: "Merge", ...overrides };
}

export function defaultNoopData(overrides: Partial<NoopNodeData> = {}): NoopNodeData {
  return { label: "No operation", ...overrides };
}

export function defaultStopData(overrides: Partial<StopNodeData> = {}): StopNodeData {
  return { label: "Stop", message: "", failRun: true, ...overrides };
}

export function defaultApprovalData(overrides: Partial<ApprovalNodeData> = {}): ApprovalNodeData {
  return { label: "Human approval", message: "Approve this step?", ...overrides };
}

export function defaultGmailData(overrides: Partial<GmailNodeData> = {}): GmailNodeData {
  return {
    label: "Gmail",
    credentialId: "",
    resource: "message",
    operation: "send",
    to: "",
    subject: "",
    emailType: "text",
    message: "",
    cc: "",
    bcc: "",
    senderName: "",
    messageId: "",
    labelName: "",
    limit: 10,
    search: "",
    ...overrides,
  };
}

export function defaultWebhookData(overrides: Partial<WebhookNodeData> = {}): WebhookNodeData {
  return { label: "Webhook", method: "POST", ...overrides };
}

export function defaultFormData(overrides: Partial<FormNodeData> = {}): FormNodeData {
  return { label: "Form", title: "", fieldsText: "Name\nEmail\nMessage", ...overrides };
}

export const CLASSIFIER_SYSTEM_TEMPLATE =
  "Please classify the text provided by the user into one of the following categories: {categories}, and use the provided formatting instructions below. Don't explain, and only output the json.";

export const EXTRACTOR_SYSTEM_TEMPLATE =
  "You are an expert extraction algorithm. Only extract relevant information from the text. If you do not know the value of an attribute asked to extract, you may omit the attribute's value.";

export function defaultClassifierData(overrides: Partial<TextClassifierNodeData> = {}): TextClassifierNodeData {
  return {
    label: "Text Classifier",
    model: DEFAULT_MODEL,
    source: "text",
    varName: "",
    text: "",
    categories: [
      { id: "category_a", label: "Category A", description: "" },
      { id: "category_b", label: "Category B", description: "" },
    ],
    allowMultiple: false,
    whenNoMatch: "discard",
    includeConfidence: false,
    systemPromptTemplate: CLASSIFIER_SYSTEM_TEMPLATE,
    autoFix: true,
    ...overrides,
  };
}

export function defaultExtractorData(overrides: Partial<InfoExtractorNodeData> = {}): InfoExtractorNodeData {
  return {
    label: "Information Extractor",
    model: DEFAULT_MODEL,
    source: "text",
    varName: "",
    text: "",
    schemaType: "descriptions",
    attributes: [{ name: "name", type: "string", description: "", required: false }],
    exampleJson: "",
    jsonSchemaText: "",
    systemPromptTemplate: EXTRACTOR_SYSTEM_TEMPLATE,
    ...overrides,
  };
}

export function defaultSummarizerData(overrides: Partial<SummarizerNodeData> = {}): SummarizerNodeData {
  return {
    label: "Summarize Text",
    model: DEFAULT_MODEL,
    source: "text",
    varName: "",
    text: "",
    length: "medium",
    instructions: "",
    ...overrides,
  };
}

export function defaultAggregateData(overrides: Partial<AggregateNodeData> = {}): AggregateNodeData {
  return {
    label: "Summarize",
    source: "text",
    varName: "",
    fields: [{ aggregation: "count", field: "", includeEmpty: false }],
    splitBy: "",
    outputFormat: "separate",
    ignoreInvalid: false,
    disableDotNotation: false,
    ...overrides,
  };
}

/** Build a node of any kind with sensible defaults (used by the palette drop handler). */
export function createNode(
  kind: NodeKind,
  id: string,
  position: { x: number; y: number },
  toolId?: string,
): GraphNode {
  switch (kind) {
    case "start":
      return { id, type: "start", position, data: defaultStartData() };
    case "agent":
      return { id, type: "agent", position, data: defaultAgentData() };
    case "tool":
      return { id, type: "tool", position, data: defaultToolData(toolId ?? "calculator") };
    case "router":
      return { id, type: "router", position, data: defaultRouterData() };
    case "end":
      return { id, type: "end", position, data: defaultEndData() };
    case "if":
      return { id, type: "if", position, data: defaultIfData() };
    case "switch":
      return { id, type: "switch", position, data: defaultSwitchData() };
    case "set":
      return { id, type: "set", position, data: defaultSetData() };
    case "code":
      return { id, type: "code", position, data: defaultCodeData() };
    case "wait":
      return { id, type: "wait", position, data: defaultWaitData() };
    case "loop":
      return { id, type: "loop", position, data: defaultLoopData() };
    case "datetime":
      return { id, type: "datetime", position, data: defaultDatetimeData() };
    case "merge":
      return { id, type: "merge", position, data: defaultMergeData() };
    case "noop":
      return { id, type: "noop", position, data: defaultNoopData() };
    case "stop":
      return { id, type: "stop", position, data: defaultStopData() };
    case "approval":
      return { id, type: "approval", position, data: defaultApprovalData() };
    case "gmail":
      return { id, type: "gmail", position, data: defaultGmailData() };
    case "webhook":
      return { id, type: "webhook", position, data: defaultWebhookData() };
    case "form":
      return { id, type: "form", position, data: defaultFormData() };
    case "classifier":
      return { id, type: "classifier", position, data: defaultClassifierData() };
    case "extractor":
      return { id, type: "extractor", position, data: defaultExtractorData() };
    case "summarizer":
      return { id, type: "summarizer", position, data: defaultSummarizerData() };
    case "aggregate":
      return { id, type: "aggregate", position, data: defaultAggregateData() };
  }
}

export function edge(
  source: string,
  target: string,
  sourceHandle: string = HANDLES.out,
  targetHandle: string = HANDLES.in,
): GraphEdge {
  return {
    id: `e-${source}-${sourceHandle}-${target}`,
    source,
    target,
    sourceHandle,
    targetHandle,
  };
}

/** The graph every blank agent starts with: Start → Agent → End. */
export function createDefaultGraph(agentOverrides: Partial<AgentNodeData> = {}): AgentGraph {
  return {
    version: 1,
    settings: { recursionLimit: 40 },
    nodes: [
      { id: "start", type: "start", position: { x: 0, y: 160 }, data: defaultStartData() },
      { id: "agent", type: "agent", position: { x: 280, y: 120 }, data: defaultAgentData(agentOverrides) },
      { id: "end", type: "end", position: { x: 640, y: 160 }, data: defaultEndData() },
    ],
    edges: [edge("start", "agent"), edge("agent", "end")],
  };
}
