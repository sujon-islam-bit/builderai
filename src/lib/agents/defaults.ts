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
  GoogleSheetsNodeData,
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
  CompressionNodeData,
  CryptoNodeData,
  EditimageNodeData,
  DatatableNodeData,
  EvaluationNodeData,
  EvaluationtriggerNodeData,
  FromfileNodeData,
  TofileNodeData,
  DedupeNodeData,
  FilterNodeData,
  HtmlNodeData,
  LimitNodeData,
  MarkdownNodeData,
  RenamekeysNodeData,
  SortNodeData,
  SplitoutNodeData,
  XmlNodeData,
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

export function defaultGoogleSheetsData(overrides: Partial<GoogleSheetsNodeData> = {}): GoogleSheetsNodeData {
  return {
    label: "Google Sheets",
    operation: "readRows",
    spreadsheetId: "",
    range: "A1:Z100",
    values: "",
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

export function defaultFilterData(overrides: Partial<FilterNodeData> = {}): FilterNodeData {
  return {
    label: "Filter",
    source: "text",
    varName: "",
    conditions: [{ field: "", operator: "equals", value: "" }],
    combinator: "and",
    ignoreCase: true,
    convertTypes: false,
    ...overrides,
  };
}

export function defaultLimitData(overrides: Partial<LimitNodeData> = {}): LimitNodeData {
  return { label: "Limit", source: "text", varName: "", maxItems: 1, keep: "first", ...overrides };
}

export function defaultDedupeData(overrides: Partial<DedupeNodeData> = {}): DedupeNodeData {
  return { label: "Remove Duplicates", source: "text", varName: "", compare: "all", fields: "", ...overrides };
}

export function defaultSplitoutData(overrides: Partial<SplitoutNodeData> = {}): SplitoutNodeData {
  return {
    label: "Split Out",
    source: "text",
    varName: "",
    field: "",
    include: "none",
    includeFields: "",
    destinationField: "",
    disableDotNotation: false,
    ...overrides,
  };
}

export function defaultSortData(overrides: Partial<SortNodeData> = {}): SortNodeData {
  return {
    label: "Sort",
    source: "text",
    varName: "",
    mode: "simple",
    fields: [{ field: "", order: "asc" }],
    code: "",
    disableDotNotation: false,
    ...overrides,
  };
}

export function defaultRenamekeysData(overrides: Partial<RenamekeysNodeData> = {}): RenamekeysNodeData {
  return { label: "Rename Keys", source: "text", varName: "", keys: [{ current: "", new: "" }], regexes: [], ...overrides };
}

export function defaultHtmlData(overrides: Partial<HtmlNodeData> = {}): HtmlNodeData {
  return {
    label: "HTML",
    source: "text",
    varName: "",
    operation: "template",
    html: "",
    sourceField: "data",
    values: [],
    capitalizeHeaders: false,
    caption: "",
    trimValues: true,
    ...overrides,
  };
}

export function defaultMarkdownData(overrides: Partial<MarkdownNodeData> = {}): MarkdownNodeData {
  return { label: "Markdown", source: "text", varName: "", mode: "markdownToHtml", ...overrides };
}

export function defaultXmlData(overrides: Partial<XmlNodeData> = {}): XmlNodeData {
  return { label: "XML", source: "text", varName: "", mode: "xmlToJson", attributeKey: "$", charKey: "_", rootName: "root", ...overrides };
}

export function defaultCryptoData(overrides: Partial<CryptoNodeData> = {}): CryptoNodeData {
  return {
    label: "Crypto",
    source: "text",
    varName: "",
    action: "hash",
    hashType: "sha256",
    encoding: "hex",
    secret: "",
    generateType: "uuid",
    length: 32,
    ...overrides,
  };
}

export function defaultTofileData(overrides: Partial<TofileNodeData> = {}): TofileNodeData {
  return {
    label: "Convert to File",
    source: "text",
    varName: "",
    operation: "csv",
    fileName: "",
    delimiter: ",",
    headerRow: true,
    formatJson: false,
    eventTitle: "",
    eventStart: "",
    eventEnd: "",
    eventLocation: "",
    eventDescription: "",
    ...overrides,
  };
}

export function defaultFromfileData(overrides: Partial<FromfileNodeData> = {}): FromfileNodeData {
  return { label: "Extract from File", source: "text", varName: "", operation: "csv", delimiter: ",", headerRow: true, ...overrides };
}

export function defaultCompressionData(overrides: Partial<CompressionNodeData> = {}): CompressionNodeData {
  return { label: "Compression", source: "text", varName: "", operation: "compress", format: "zip", fileName: "", ...overrides };
}

export function defaultEditimageData(overrides: Partial<EditimageNodeData> = {}): EditimageNodeData {
  return {
    label: "Edit Image",
    source: "text",
    varName: "",
    operation: "resize",
    width: 500,
    height: 500,
    posX: 0,
    posY: 0,
    degrees: 90,
    blurRadius: 5,
    bgColor: "#ffffff",
    outputFormat: "png",
    ...overrides,
  };
}

export function defaultDatatableData(overrides: Partial<DatatableNodeData> = {}): DatatableNodeData {
  return {
    label: "Data Table",
    tableId: "",
    operation: "get",
    filterColumn: "",
    filterValue: "",
    valuesText: "",
    limit: 100,
    ...overrides,
  };
}

export function defaultEvaluationtriggerData(
  overrides: Partial<EvaluationtriggerNodeData> = {},
): EvaluationtriggerNodeData {
  return {
    label: "Evaluation Trigger",
    tableId: "",
    limitRows: false,
    maxRows: 10,
    ...overrides,
  };
}

export function defaultEvaluationData(overrides: Partial<EvaluationNodeData> = {}): EvaluationNodeData {
  return {
    label: "Evaluation",
    operation: "setoutputs",
    valuesText: "",
    metric: "correctness",
    expectedAnswer: "",
    actualAnswer: "{{text}}",
    prompt: "",
    metricName: "",
    customMetricsText: "",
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
    case "googlesheets":
      return { id, type: "googlesheets", position, data: defaultGoogleSheetsData() };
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
    case "filter":
      return { id, type: "filter", position, data: defaultFilterData() };
    case "limit":
      return { id, type: "limit", position, data: defaultLimitData() };
    case "dedupe":
      return { id, type: "dedupe", position, data: defaultDedupeData() };
    case "splitout":
      return { id, type: "splitout", position, data: defaultSplitoutData() };
    case "sort":
      return { id, type: "sort", position, data: defaultSortData() };
    case "renamekeys":
      return { id, type: "renamekeys", position, data: defaultRenamekeysData() };
    case "html":
      return { id, type: "html", position, data: defaultHtmlData() };
    case "markdown":
      return { id, type: "markdown", position, data: defaultMarkdownData() };
    case "xml":
      return { id, type: "xml", position, data: defaultXmlData() };
    case "crypto":
      return { id, type: "crypto", position, data: defaultCryptoData() };
    case "tofile":
      return { id, type: "tofile", position, data: defaultTofileData() };
    case "fromfile":
      return { id, type: "fromfile", position, data: defaultFromfileData() };
    case "compression":
      return { id, type: "compression", position, data: defaultCompressionData() };
    case "editimage":
      return { id, type: "editimage", position, data: defaultEditimageData() };
    case "datatable":
      return { id, type: "datatable", position, data: defaultDatatableData() };
    case "evaluationtrigger":
      return { id, type: "evaluationtrigger", position, data: defaultEvaluationtriggerData() };
    case "evaluation":
      return { id, type: "evaluation", position, data: defaultEvaluationData() };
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
    notes: [],
    settings: { recursionLimit: 40 },
    nodes: [
      { id: "start", type: "start", position: { x: 0, y: 160 }, data: defaultStartData() },
      { id: "agent", type: "agent", position: { x: 280, y: 120 }, data: defaultAgentData(agentOverrides) },
      { id: "end", type: "end", position: { x: 640, y: 160 }, data: defaultEndData() },
    ],
    edges: [edge("start", "agent"), edge("agent", "end")],
  };
}
