import "server-only";

import { graphToJson } from "@/lib/agents/data";
import {
  createNode,
  defaultAggregateData,
  defaultCompressionData,
  defaultCryptoData,
  defaultEditimageData,
  defaultDatatableData,
  defaultFromfileData,
  defaultTofileData,
  defaultDedupeData,
  defaultFilterData,
  defaultHtmlData,
  defaultLimitData,
  defaultMarkdownData,
  defaultRenamekeysData,
  defaultSortData,
  defaultSplitoutData,
  defaultXmlData,
  defaultAgentData,
  defaultClassifierData,
  defaultExtractorData,
  defaultSummarizerData,
  defaultApprovalData,
  defaultCodeData,
  defaultFormData,
  defaultGmailData,
  defaultGoogleSheetsData,
  defaultDatetimeData,
  defaultEvaluationData,
  defaultEvaluationtriggerData,
  defaultIfData,
  defaultLoopData,
  defaultRouterData,
  defaultSetData,
  defaultStopData,
  defaultSwitchData,
  defaultWaitData,
  defaultWebhookData,
  edge,
} from "@/lib/agents/defaults";
import {
  GMAIL_OPERATIONS,
  GOOGLESHEETS_OPERATIONS,
  HANDLES,
  parseAgentGraph,
  WEBHOOK_METHODS,
  type AgentGraph,
  type GraphNode,
} from "@/lib/agents/schema";
import { validateGraph } from "@/lib/agents/validate";
import { agentLimitError } from "@/lib/billing";
import { prisma } from "@/lib/prisma";
import { TOOL_CATALOG } from "@/lib/tools/catalog";

export interface CreateAgentSpec {
  name: string;
  description: string;
  systemPrompt: string;
  tools: string[];
  welcomeMessage?: string;
  /** Owning project (chat space); null/omitted = Personal. */
  projectId?: string | null;
}

/**
 * Turn the build assistant's spec into a real agent: Start → Agent → End
 * with the chosen tools attached to the agent (the same shape the builder's
 * own templates produce). Respects the plan's agent limit.
 */
export async function createAgentFromSpec(
  userId: string,
  spec: CreateAgentSpec,
): Promise<{ ok: true; id: string; name: string } | { ok: false; error: string }> {
  const limit = await agentLimitError(userId);
  if (limit) return { ok: false, error: limit };

  const name = spec.name.trim().slice(0, 80) || "Untitled agent";
  const description = spec.description.trim().slice(0, 300);
  const toolIds = [...new Set(spec.tools)].filter((id) => TOOL_CATALOG.some((t) => t.id === id)).slice(0, 5);

  const nodes: AgentGraph["nodes"] = [
    {
      id: "start",
      type: "start",
      position: { x: 0, y: 160 },
      data: { label: "Start", welcomeMessage: (spec.welcomeMessage ?? "").slice(0, 500) },
    },
    {
      id: "agent",
      type: "agent",
      position: { x: 280, y: 120 },
      data: defaultAgentData({ label: name, systemPrompt: spec.systemPrompt.slice(0, 20_000) }),
    },
    { id: "end", type: "end", position: { x: 640, y: 160 }, data: { label: "End" } },
  ];
  const edges: AgentGraph["edges"] = [edge("start", "agent"), edge("agent", "end")];

  toolIds.forEach((toolId, i) => {
    const id = `tool-${toolId}`;
    nodes.push(createNode("tool", id, { x: 200 + i * 180, y: 360 }, toolId));
    edges.push(edge("agent", id, HANDLES.tools, HANDLES.in));
  });

  const graph: AgentGraph = { version: 1, notes: [], settings: { recursionLimit: 40 }, nodes, edges };
  const errors = validateGraph(graph).filter((i) => i.level === "error");
  if (errors.length > 0) return { ok: false, error: errors.map((e) => e.message).join(" ") };

  const agent = await prisma.agent.create({
    data: { userId, name, description, projectId: spec.projectId ?? null, graph: graphToJson(graph) },
    select: { id: true, name: true },
  });
  return { ok: true, id: agent.id, name: agent.name };
}

/* ------------------------------------------------------------------ */
/* v2 — full workflows: the assistant describes nodes + edges as a     */
/* plain spec; this module turns it into a validated canvas graph.     */
/* ------------------------------------------------------------------ */

export interface WorkflowNodeSpec {
  key: string;
  kind: string;
  label?: string;
  system_prompt?: string;
  tools?: string[];
  welcome_message?: string;
  fields?: { name: string; value: string }[];
  output_template?: string;
  source?: string;
  var_name?: string;
  operator?: string;
  value?: string;
  cases?: { label: string; operator?: string; value?: string }[];
  code?: string;
  seconds?: number;
  max_items?: number;
  operation?: string;
  amount?: number;
  unit?: string;
  format?: string;
  message?: string;
  fail_run?: boolean;
  instructions?: string;
  routes?: { label: string; description?: string }[];
  /** Gmail node fields */
  resource?: string;
  to?: string;
  subject?: string;
  email_type?: string;
  /** Google Sheets node fields */
  spreadsheet_id?: string;
  range?: string;
  /** Webhook trigger: HTTP method (GET/POST/PUT/PATCH/DELETE) */
  method?: string;
  /** Form trigger: page title + field labels, one per line (* = required) */
  title?: string;
  form_fields?: string;
  /** AI utility blocks (classifier / extractor / summarizer / aggregate) */
  text?: string;
  categories?: { label: string; description?: string }[];
  attributes?: { name: string; type?: string; description?: string; required?: boolean }[];
  length?: string;
  aggregations?: { aggregation: string; field?: string }[];
  split_by?: string;
  /** Data transformation blocks (filter / limit / dedupe / splitout / sort / renamekeys / html / markdown / xml / crypto) */
  conditions?: { field: string; operator?: string; value?: string }[];
  combinator?: string;
  keep?: string;
  compare?: string;
  compare_fields?: string;
  split_field?: string;
  include?: string;
  sort_fields?: { field: string; order?: string }[];
  renames?: { current: string; new: string }[];
  mode?: string;
  source_field?: string;
  values?: { key: string; selector: string; return_value?: string; attribute?: string; return_array?: boolean }[];
  action?: string;
  hash_type?: string;
  encoding?: string;
  secret?: string;
  generate_type?: string;
  /** File blocks (tofile / fromfile / compression / editimage) — operation and format reuse the shared fields above */
  file_name?: string;
  /** Data Table block: the table's id (only when the user gives one — otherwise
   * the block is created unpicked and the user chooses the table in the builder) */
  table_id?: string;
  filter_column?: string;
  filter_value?: string;
  /** Insert/Update values for the Data Table block, one "column = value" per line */
  values_text?: string;
  /** Evaluation blocks: which metric to score with (setmetrics operation) */
  metric?: string;
  /** Evaluation blocks: the reference answer a metric scores against */
  expected_answer?: string;
  /** Evaluation blocks: the text scored (defaults to "{{input}}") */
  actual_answer?: string;
  /** Evaluation blocks: display name for the metric column */
  metric_name?: string;
  /** Evaluation blocks (custom metric): "name = value" lines, values numeric */
  custom_metrics_text?: string;
}

export interface WorkflowEdgeSpec {
  from: string;
  to: string;
  branch?: string;
}

export interface WorkflowSpec {
  name: string;
  description?: string;
  nodes: WorkflowNodeSpec[];
  edges: WorkflowEdgeSpec[];
  /** Owning project (chat space); null/omitted = Personal. */
  projectId?: string | null;
}

const OPERATORS = [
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
] as const;
const TEXT_SOURCES = ["text", "input", "last_output", "var"] as const;
const LOOP_SOURCES = ["text", "input", "last_output"] as const;
const DT_OPERATIONS = ["now", "format", "add", "subtract"] as const;
const DT_UNITS = ["minutes", "hours", "days", "weeks", "months"] as const;
const DT_FORMATS = ["iso", "date", "time", "datetime", "readable"] as const;
const NODE_KINDS = [
  "start",
  "agent",
  "router",
  "if",
  "switch",
  "set",
  "code",
  "wait",
  "loop",
  "datetime",
  "merge",
  "noop",
  "stop",
  "approval",
  "gmail",
  "googlesheets",
  "webhook",
  "form",
  "classifier",
  "extractor",
  "summarizer",
  "aggregate",
  "filter",
  "limit",
  "dedupe",
  "splitout",
  "sort",
  "renamekeys",
  "html",
  "markdown",
  "xml",
  "crypto",
  "tofile",
  "fromfile",
  "compression",
  "editimage",
  "datatable",
  "evaluationtrigger",
  "evaluation",
  "end",
] as const;

function pick<T extends readonly string[]>(value: string | undefined, allowed: T, fallback: T[number]): T[number] {
  return value && (allowed as readonly string[]).includes(value) ? (value as T[number]) : fallback;
}

function cleanKey(raw: string, index: number): string {
  const key = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
  return key || `n${index + 1}`;
}

/**
 * Turn the assistant's node/edge spec into a canvas graph. Positions are
 * auto-laid-out left-to-right by depth from Start. Returns the graph or a
 * plain-language error the assistant can fix and retry.
 */
export function buildGraphFromSpec(
  spec: WorkflowSpec,
): { ok: true; graph: AgentGraph } | { ok: false; error: string } {
  if (!Array.isArray(spec.nodes) || spec.nodes.length === 0) {
    return { ok: false, error: "The workflow needs at least one step." };
  }
  if (spec.nodes.length > 50) return { ok: false, error: "That workflow is too big for one build — keep it to 50 steps or fewer, then extend it with an edit." };

  // Unique, safe keys.
  const usedKeys = new Set<string>();
  const nodesSpec = spec.nodes.map((n, i) => {
    let key = cleanKey(n.key || `n${i + 1}`, i);
    while (usedKeys.has(key)) key = `${key}_x`;
    usedKeys.add(key);
    return { ...n, key };
  });

  // Exactly one Start and one End: add whichever is missing.
  if (!nodesSpec.some((n) => n.kind === "start")) {
    nodesSpec.unshift({ key: "start", kind: "start" });
    usedKeys.add("start");
  }
  if (!nodesSpec.some((n) => n.kind === "end")) {
    nodesSpec.push({ key: "end", kind: "end" });
    usedKeys.add("end");
  }

  const branchIds = new Map<string, Map<string, string>>(); // nodeKey -> branch label -> handle id
  const nodes: GraphNode[] = [];
  const toolNodes: GraphNode[] = [];
  const toolEdges: AgentGraph["edges"] = [];

  for (const n of nodesSpec) {
    const kind = pick(n.kind, NODE_KINDS, "noop");
    const pos = { x: 0, y: 0 };
    switch (kind) {
      case "start":
        nodes.push({ id: n.key, type: "start", position: pos, data: { label: n.label?.slice(0, 60) || "Start", welcomeMessage: (n.welcome_message ?? "").slice(0, 500) } });
        break;
      case "agent": {
        nodes.push({
          id: n.key,
          type: "agent",
          position: pos,
          data: defaultAgentData({
            label: (n.label || spec.name).slice(0, 60),
            systemPrompt: (n.system_prompt ?? "You are a helpful, concise assistant.").slice(0, 20_000),
          }),
        });
        const toolIds = [...new Set(n.tools ?? [])].filter((id) => TOOL_CATALOG.some((t) => t.id === id)).slice(0, 5);
        toolIds.forEach((toolId, i) => {
          const id = `${n.key}-tool-${toolId}`;
          toolNodes.push(createNode("tool", id, { x: 0, y: 0 }, toolId));
          toolEdges.push(edge(n.key, id, HANDLES.tools, HANDLES.in));
          void i;
        });
        break;
      }
      case "router": {
        const routes = (n.routes ?? []).slice(0, 6).map((r, i) => ({
          id: `route_${i + 1}`,
          label: (r.label || `Route ${i + 1}`).slice(0, 60),
          description: (r.description ?? "").slice(0, 300),
          keywords: [],
        }));
        if (routes.length < 2) {
          routes.push(
            { id: `route_${routes.length + 1}`, label: "Route A", description: "", keywords: [] },
            { id: `route_${routes.length + 2}`, label: "Route B", description: "", keywords: [] },
          );
        }
        const map = new Map<string, string>();
        routes.forEach((r) => map.set(r.label.toLowerCase(), r.id));
        map.set("default", HANDLES.defaultRoute);
        branchIds.set(n.key, map);
        nodes.push({
          id: n.key,
          type: "router",
          position: pos,
          data: defaultRouterData({
            label: (n.label || "Router").slice(0, 60),
            instructions: (n.instructions ?? "").slice(0, 2_000),
            routes,
          }),
        });
        break;
      }
      case "if":
        nodes.push({
          id: n.key,
          type: "if",
          position: pos,
          data: defaultIfData({
            label: (n.label || "If").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            operator: pick(n.operator, OPERATORS, "contains"),
            value: (n.value ?? "").slice(0, 2_000),
          }),
        });
        break;
      case "switch": {
        const cases = (n.cases ?? []).slice(0, 8).map((c, i) => ({
          id: `case_${i + 1}`,
          label: (c.label || `Case ${i + 1}`).slice(0, 60),
          operator: pick(c.operator, OPERATORS, "contains"),
          value: (c.value ?? "").slice(0, 2_000),
        }));
        if (cases.length === 0) return { ok: false, error: `The Switch step "${n.key}" needs at least one case.` };
        const map = new Map<string, string>();
        cases.forEach((c) => map.set(c.label.toLowerCase(), c.id));
        branchIds.set(n.key, map);
        nodes.push({
          id: n.key,
          type: "switch",
          position: pos,
          data: defaultSwitchData({
            label: (n.label || "Switch").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            cases,
          }),
        });
        break;
      }
      case "set": {
        const fields = (n.fields ?? [])
          .filter((f) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(f.name ?? ""))
          .slice(0, 10)
          .map((f) => ({ name: f.name.slice(0, 60), value: (f.value ?? "").slice(0, 4_000) }));
        if (fields.length === 0) return { ok: false, error: `The Set step "${n.key}" needs at least one field (name + value).` };
        nodes.push({
          id: n.key,
          type: "set",
          position: pos,
          data: defaultSetData({
            label: (n.label || "Set").slice(0, 60),
            fields,
            outputTemplate: (n.output_template ?? "").slice(0, 4_000),
          }),
        });
        break;
      }
      case "code":
        nodes.push({
          id: n.key,
          type: "code",
          position: pos,
          data: defaultCodeData({ label: (n.label || "Code").slice(0, 60), code: (n.code ?? "return text;").slice(0, 20_000) }),
        });
        break;
      case "wait":
        nodes.push({
          id: n.key,
          type: "wait",
          position: pos,
          data: defaultWaitData({ label: (n.label || "Wait").slice(0, 60), seconds: Math.min(120, Math.max(1, Math.round(n.seconds ?? 5))) }),
        });
        break;
      case "loop":
        nodes.push({
          id: n.key,
          type: "loop",
          position: pos,
          data: defaultLoopData({
            label: (n.label || "Loop").slice(0, 60),
            source: pick(n.source, LOOP_SOURCES, "text"),
            maxItems: Math.min(10, Math.max(1, Math.round(n.max_items ?? 10))),
          }),
        });
        break;
      case "datetime":
        nodes.push({
          id: n.key,
          type: "datetime",
          position: pos,
          data: defaultDatetimeData({
            label: (n.label || "Date & Time").slice(0, 60),
            operation: pick(n.operation, DT_OPERATIONS, "now"),
            amount: Math.min(100_000, Math.max(0, Math.round(n.amount ?? 0))),
            unit: pick(n.unit, DT_UNITS, "days"),
            format: pick(n.format, DT_FORMATS, "readable"),
          }),
        });
        break;
      case "merge":
        nodes.push({ id: n.key, type: "merge", position: pos, data: { label: (n.label || "Merge").slice(0, 60) } });
        break;
      case "noop":
        nodes.push({ id: n.key, type: "noop", position: pos, data: { label: (n.label || "No operation").slice(0, 60) } });
        break;
      case "stop":
        nodes.push({
          id: n.key,
          type: "stop",
          position: pos,
          data: defaultStopData({
            label: (n.label || "Stop").slice(0, 60),
            message: (n.message ?? "").slice(0, 1_000),
            failRun: n.fail_run ?? true,
          }),
        });
        break;
      case "approval":
        nodes.push({
          id: n.key,
          type: "approval",
          position: pos,
          data: defaultApprovalData({
            label: (n.label || "Human approval").slice(0, 60),
            message: (n.message || "Approve this step?").slice(0, 500),
          }),
        });
        break;
      case "gmail":
        nodes.push({
          id: n.key,
          type: "gmail",
          position: pos,
          data: defaultGmailData({
            label: (n.label || "Gmail").slice(0, 60),
            resource: pick(n.resource, ["message", "label", "draft", "thread"] as const, "message"),
            operation: pick(n.operation, GMAIL_OPERATIONS, "send"),
            to: (n.to ?? "").slice(0, 500),
            subject: (n.subject ?? "").slice(0, 500),
            message: (n.message ?? "").slice(0, 5_000),
            emailType: n.email_type === "html" ? "html" : "text",
          }),
        });
        break;
      case "googlesheets":
        nodes.push({
          id: n.key,
          type: "googlesheets",
          position: pos,
          data: defaultGoogleSheetsData({
            label: (n.label || "Google Sheets").slice(0, 60),
            operation: pick(n.operation, GOOGLESHEETS_OPERATIONS, "readRows"),
            spreadsheetId: (n.spreadsheet_id ?? "").slice(0, 500),
            range: (n.range || "A1:Z100").slice(0, 200),
            values: (n.values_text ?? "").slice(0, 10_000),
          }),
        });
        break;
      case "webhook":
        nodes.push({
          id: n.key,
          type: "webhook",
          position: pos,
          data: defaultWebhookData({
            label: (n.label || "Webhook").slice(0, 60),
            method: pick(n.method, WEBHOOK_METHODS, "POST"),
          }),
        });
        break;
      case "form":
        nodes.push({
          id: n.key,
          type: "form",
          position: pos,
          data: defaultFormData({
            label: (n.label || "Form").slice(0, 60),
            title: (n.title ?? "").slice(0, 200),
            fieldsText: (n.form_fields ?? "Name\nEmail\nMessage").slice(0, 1000),
          }),
        });
        break;
      case "classifier": {
        const categories = (n.categories ?? []).slice(0, 12).map((c, i) => ({
          id: `category_${i + 1}`,
          label: (c.label || `Category ${i + 1}`).slice(0, 60),
          description: (c.description ?? "").slice(0, 500),
        }));
        if (categories.length === 0) return { ok: false, error: `The Text Classifier step "${n.key}" needs at least one category.` };
        const map = new Map<string, string>();
        categories.forEach((c) => map.set(c.label.toLowerCase(), c.id));
        branchIds.set(n.key, map);
        nodes.push({
          id: n.key,
          type: "classifier",
          position: pos,
          data: defaultClassifierData({
            label: (n.label || "Text Classifier").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            text: (n.text ?? "").slice(0, 8_000),
            categories,
          }),
        });
        break;
      }
      case "extractor": {
        const attributes = (n.attributes ?? [])
          .filter((a) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(a.name ?? ""))
          .slice(0, 20)
          .map((a) => ({
            name: a.name.slice(0, 60),
            type: pick(a.type, ["string", "number", "boolean", "date"] as const, "string"),
            description: (a.description ?? "").slice(0, 500),
            required: a.required ?? false,
          }));
        if (attributes.length === 0) return { ok: false, error: `The Information Extractor step "${n.key}" needs at least one attribute.` };
        nodes.push({
          id: n.key,
          type: "extractor",
          position: pos,
          data: defaultExtractorData({
            label: (n.label || "Information Extractor").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            text: (n.text ?? "").slice(0, 8_000),
            attributes,
          }),
        });
        break;
      }
      case "summarizer":
        nodes.push({
          id: n.key,
          type: "summarizer",
          position: pos,
          data: defaultSummarizerData({
            label: (n.label || "Summarize Text").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            text: (n.text ?? "").slice(0, 8_000),
            length: pick(n.length, ["short", "medium", "detailed"] as const, "medium"),
            instructions: (n.instructions ?? "").slice(0, 2_000),
          }),
        });
        break;
      case "aggregate": {
        const fields = (n.aggregations ?? []).slice(0, 10).map((a) => ({
          aggregation: pick(a.aggregation, ["append", "average", "concatenate", "count", "countUnique", "max", "min", "sum"] as const, "count"),
          field: (a.field ?? "").slice(0, 120),
          includeEmpty: false,
        }));
        nodes.push({
          id: n.key,
          type: "aggregate",
          position: pos,
          data: defaultAggregateData({
            label: (n.label || "Summarize").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            fields: fields.length > 0 ? fields : [{ aggregation: "count" as const, field: "", includeEmpty: false }],
            splitBy: (n.split_by ?? "").slice(0, 300),
          }),
        });
        break;
      }
      case "filter": {
        const conditions = (n.conditions ?? []).slice(0, 20).map((c) => ({
          field: (c.field ?? "").slice(0, 120),
          operator: pick(c.operator, ["exists", "not_exists", "empty", "not_empty", "equals", "not_equals", "contains", "not_contains", "starts_with", "not_starts_with", "ends_with", "not_ends_with", "regex", "not_regex", "gt", "lt", "gte", "lte", "is_true", "is_false", "len_equals", "len_not_equals", "len_gt", "len_lt", "len_gte", "len_lte"] as const, "equals"),
          value: (c.value ?? "").slice(0, 2000),
        }));
        nodes.push({
          id: n.key,
          type: "filter",
          position: pos,
          data: defaultFilterData({
            label: (n.label || "Filter").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            conditions: conditions.length > 0 ? conditions : [{ field: "", operator: "equals" as const, value: "" }],
            combinator: pick(n.combinator, ["and", "or"] as const, "and"),
          }),
        });
        break;
      }
      case "limit":
        nodes.push({
          id: n.key,
          type: "limit",
          position: pos,
          data: defaultLimitData({
            label: (n.label || "Limit").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            maxItems: Math.min(100000, Math.max(1, n.max_items ?? 1)),
            keep: pick(n.keep, ["first", "last"] as const, "first"),
          }),
        });
        break;
      case "dedupe":
        nodes.push({
          id: n.key,
          type: "dedupe",
          position: pos,
          data: defaultDedupeData({
            label: (n.label || "Remove Duplicates").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            compare: pick(n.compare, ["all", "except", "selected"] as const, "all"),
            fields: (n.compare_fields ?? "").slice(0, 500),
          }),
        });
        break;
      case "splitout":
        nodes.push({
          id: n.key,
          type: "splitout",
          position: pos,
          data: defaultSplitoutData({
            label: (n.label || "Split Out").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            field: (n.split_field ?? "").slice(0, 120),
            include: pick(n.include, ["none", "all", "selected"] as const, "none"),
            includeFields: (n.compare_fields ?? "").slice(0, 500),
          }),
        });
        break;
      case "sort": {
        const fields = (n.sort_fields ?? []).slice(0, 10).map((f) => ({
          field: (f.field ?? "").slice(0, 120),
          order: pick(f.order, ["asc", "desc"] as const, "asc"),
        }));
        nodes.push({
          id: n.key,
          type: "sort",
          position: pos,
          data: defaultSortData({
            label: (n.label || "Sort").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            mode: pick(n.mode, ["simple", "random", "code"] as const, "simple"),
            fields: fields.length > 0 ? fields : [{ field: "", order: "asc" as const }],
            code: (n.code ?? "").slice(0, 8000),
          }),
        });
        break;
      }
      case "renamekeys": {
        const keys = (n.renames ?? []).slice(0, 30).map((r) => ({
          current: (r.current ?? "").slice(0, 120),
          new: (r.new ?? "").slice(0, 120),
        }));
        nodes.push({
          id: n.key,
          type: "renamekeys",
          position: pos,
          data: defaultRenamekeysData({
            label: (n.label || "Rename Keys").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            keys: keys.length > 0 ? keys : [{ current: "", new: "" }],
          }),
        });
        break;
      }
      case "html": {
        const values = (n.values ?? []).slice(0, 20).map((v) => ({
          key: (v.key ?? "").slice(0, 120),
          selector: (v.selector ?? "").slice(0, 300),
          returnValue: pick(v.return_value, ["text", "attribute", "html", "value"] as const, "text"),
          attribute: (v.attribute ?? "").slice(0, 120),
          returnArray: v.return_array ?? false,
        }));
        nodes.push({
          id: n.key,
          type: "html",
          position: pos,
          data: defaultHtmlData({
            label: (n.label || "HTML").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            operation: pick(n.operation, ["template", "extract", "table"] as const, "template"),
            html: (n.text ?? "").slice(0, 20000),
            sourceField: (n.source_field ?? "data").slice(0, 120),
            values,
          }),
        });
        break;
      }
      case "markdown":
        nodes.push({
          id: n.key,
          type: "markdown",
          position: pos,
          data: defaultMarkdownData({
            label: (n.label || "Markdown").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            mode: pick(n.mode, ["htmlToMarkdown", "markdownToHtml"] as const, "markdownToHtml"),
          }),
        });
        break;
      case "xml":
        nodes.push({
          id: n.key,
          type: "xml",
          position: pos,
          data: defaultXmlData({
            label: (n.label || "XML").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            mode: pick(n.mode, ["xmlToJson", "jsonToXml"] as const, "xmlToJson"),
          }),
        });
        break;
      case "crypto":
        nodes.push({
          id: n.key,
          type: "crypto",
          position: pos,
          data: defaultCryptoData({
            label: (n.label || "Crypto").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            action: pick(n.action, ["hash", "hmac", "generate", "encrypt", "decrypt"] as const, "hash"),
            hashType: pick(n.hash_type, ["md5", "sha1", "sha256", "sha384", "sha512", "sha3-256", "sha3-384", "sha3-512"] as const, "sha256"),
            encoding: pick(n.encoding, ["hex", "base64"] as const, "hex"),
            secret: (n.secret ?? "").slice(0, 2000),
            generateType: pick(n.generate_type, ["uuid", "ascii", "base64", "hex"] as const, "uuid"),
            length: Math.min(512, Math.max(8, n.max_items ?? 32)),
          }),
        });
        break;
      case "tofile":
        nodes.push({
          id: n.key,
          type: "tofile",
          position: pos,
          data: defaultTofileData({
            label: (n.label || "Convert to File").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            operation: pick(n.operation, ["csv", "json", "text", "html", "ics", "base64"] as const, "csv"),
            fileName: (n.file_name ?? "").slice(0, 200),
          }),
        });
        break;
      case "fromfile":
        nodes.push({
          id: n.key,
          type: "fromfile",
          position: pos,
          data: defaultFromfileData({
            label: (n.label || "Extract from File").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            operation: pick(n.operation, ["csv", "json", "text", "xml", "html", "base64"] as const, "csv"),
          }),
        });
        break;
      case "compression":
        nodes.push({
          id: n.key,
          type: "compression",
          position: pos,
          data: defaultCompressionData({
            label: (n.label || "Compression").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            operation: pick(n.operation, ["compress", "decompress"] as const, "compress"),
            format: pick(n.format, ["zip", "gzip"] as const, "zip"),
            fileName: (n.file_name ?? "").slice(0, 200),
          }),
        });
        break;
      case "editimage":
        nodes.push({
          id: n.key,
          type: "editimage",
          position: pos,
          data: defaultEditimageData({
            label: (n.label || "Edit Image").slice(0, 60),
            source: pick(n.source, TEXT_SOURCES, "text"),
            varName: (n.var_name ?? "").slice(0, 60),
            operation: pick(n.operation, ["resize", "crop", "rotate", "blur", "create", "getinfo"] as const, "resize"),
          }),
        });
        break;
      case "datatable":
        nodes.push({
          id: n.key,
          type: "datatable",
          position: pos,
          data: defaultDatatableData({
            label: (n.label || "Data Table").slice(0, 60),
            tableId: (n.table_id ?? "").slice(0, 100),
            operation: pick(n.operation, ["get", "insert", "update", "delete"] as const, "get"),
            filterColumn: (n.filter_column ?? "").slice(0, 120),
            filterValue: (n.filter_value ?? "").slice(0, 2000),
            valuesText: (n.values_text ?? "").slice(0, 10_000),
            limit: Math.min(1000, Math.max(1, n.max_items ?? 100)),
          }),
        });
        break;
      case "evaluationtrigger":
        nodes.push({
          id: n.key,
          type: "evaluationtrigger",
          position: pos,
          data: defaultEvaluationtriggerData({
            label: (n.label || "Evaluation Trigger").slice(0, 60),
            tableId: (n.table_id ?? "").slice(0, 100),
          }),
        });
        break;
      case "evaluation":
        nodes.push({
          id: n.key,
          type: "evaluation",
          position: pos,
          data: defaultEvaluationData({
            label: (n.label || "Evaluation").slice(0, 60),
            operation: pick(n.operation, ["setinputs", "setoutputs", "setmetrics", "checkevaluating"] as const, "setoutputs"),
            valuesText: (n.values_text ?? "").slice(0, 10_000),
            metric: pick(n.metric, ["correctness", "helpfulness", "similarity", "categorization", "toolsused", "custom"] as const, "correctness"),
            expectedAnswer: (n.expected_answer ?? "").slice(0, 4000),
            actualAnswer: (n.actual_answer ?? "{{text}}").slice(0, 4000),
            metricName: (n.metric_name ?? "").slice(0, 80),
            customMetricsText: (n.custom_metrics_text ?? "").slice(0, 10_000),
          }),
        });
        break;
      case "end":
        nodes.push({ id: n.key, type: "end", position: pos, data: { label: (n.label || "End").slice(0, 60) } });
        break;
    }
  }

  const kindOf = new Map(nodesSpec.map((n) => [n.key, pick(n.kind, NODE_KINDS, "noop")]));
  const edges: AgentGraph["edges"] = [];
  const branchUse = new Map<string, number>();
  for (const e of spec.edges ?? []) {
    if (!usedKeys.has(e.from) || !usedKeys.has(e.to) || e.from === e.to) continue;
    const fromKind = kindOf.get(e.from);
    let handle: string = HANDLES.out;
    if (fromKind === "if") {
      handle = e.branch === "false" ? HANDLES.falseBranch : HANDLES.trueBranch;
    } else if (fromKind === "evaluation") {
      // Only "Check If Evaluating" branches; the other operations ignore
      // branch labels and keep the plain out handle.
      const fromSpec = nodesSpec.find((n) => n.key === e.from);
      if (fromSpec?.operation === "checkevaluating") {
        const count = branchUse.get(e.from) ?? 0;
        branchUse.set(e.from, count + 1);
        handle =
          e.branch === "normal"
            ? HANDLES.normalBranch
            : e.branch === "evaluation"
              ? HANDLES.evaluationBranch
              : count === 0
                ? HANDLES.evaluationBranch
                : HANDLES.normalBranch;
      }
    } else if (fromKind === "filter") {
      handle = e.branch === "discarded" ? HANDLES.discarded : HANDLES.kept;
    } else if (fromKind === "approval" || fromKind === "gmail") {
      // Gmail's default operation (Send) branches like an approval; other
      // Gmail operations use the plain out handle.
      const fromSpec = nodesSpec.find((n) => n.key === e.from);
      const gmailPlain = fromKind === "gmail" && !!fromSpec?.operation && !["send", "reply"].includes(fromSpec.operation);
      if (gmailPlain) {
        handle = HANDLES.out;
      } else {
        const count = branchUse.get(e.from) ?? 0;
        branchUse.set(e.from, count + 1);
        handle = e.branch === "rejected" ? HANDLES.rejected : e.branch === "approved" ? HANDLES.approved : count === 0 ? HANDLES.approved : HANDLES.rejected;
      }
    } else if (fromKind === "loop") {
      const count = branchUse.get(e.from) ?? 0;
      branchUse.set(e.from, count + 1);
      handle = e.branch === "done" ? HANDLES.loopDone : e.branch === "loop" ? HANDLES.loopBody : count === 0 ? HANDLES.loopBody : HANDLES.loopDone;
    } else if (fromKind === "switch" || fromKind === "router" || fromKind === "classifier") {
      const map = branchIds.get(e.from);
      const found =
        fromKind === "switch" && e.branch?.toLowerCase() === "default"
          ? HANDLES.defaultRoute
          : e.branch
            ? map?.get(e.branch.toLowerCase())
            : undefined;
      handle =
        found ??
        (fromKind === "classifier" && e.branch?.toLowerCase() === "other"
          ? HANDLES.other
          : fromKind === "router"
            ? HANDLES.defaultRoute
            : ((map?.values().next().value as string) ?? HANDLES.out));
    }
    edges.push(edge(e.from, e.to, handle, HANDLES.in));
  }

  // If the model forgot to wire Start (or End), connect the obvious chain.
  const hasIncoming = new Set(edges.map((e) => e.target));
  const startNode = nodes.find((n) => n.type === "start");
  if (startNode && !edges.some((e) => e.source === startNode.id)) {
    const first = nodes.find((n) => n.type !== "start" && n.type !== "end" && !hasIncoming.has(n.id)) ?? nodes.find((n) => n.type === "agent");
    if (first) edges.push(edge(startNode.id, first.id));
  }

  // Auto-layout: depth by BFS from Start (flow edges only), stack per depth.
  const depth = new Map<string, number>();
  const start = nodes.find((n) => n.type === "start");
  if (start) {
    depth.set(start.id, 0);
    const queue = [start.id];
    while (queue.length) {
      const current = queue.shift() as string;
      const d = depth.get(current) ?? 0;
      for (const e of edges) {
        if (e.source === current && !depth.has(e.target)) {
          depth.set(e.target, d + 1);
          queue.push(e.target);
        }
      }
    }
  }
  let maxDepth = 0;
  for (const n of nodes) if (!depth.has(n.id)) depth.set(n.id, ++maxDepth + 1);
  const perDepth = new Map<number, number>();
  for (const n of nodes) {
    const d = depth.get(n.id) ?? 0;
    const row = perDepth.get(d) ?? 0;
    perDepth.set(d, row + 1);
    n.position = { x: 40 + d * 300, y: 80 + row * 190 };
  }
  for (const t of toolNodes) {
    const owner = nodes.find((n) => toolEdges.some((e) => e.source === n.id && e.target === t.id));
    const idx = toolNodes.filter((x) => toolEdges.some((e) => e.target === x.id && e.source === owner?.id)).indexOf(t);
    t.position = { x: (owner?.position.x ?? 40) - 40 + idx * 190, y: (owner?.position.y ?? 80) + 230 };
  }

  const graph: AgentGraph = {
    version: 1,
    notes: [],
    settings: { recursionLimit: 40 },
    nodes: [...nodes, ...toolNodes],
    edges: [...edges, ...toolEdges],
  };
  const errors = validateGraph(graph).filter((i) => i.level === "error");
  if (errors.length > 0) return { ok: false, error: errors.map((e) => e.message).join(" ") };
  return { ok: true, graph };
}

/** Create a full workflow (any blocks) from the assistant's spec. */
export async function createWorkflowFromSpec(
  userId: string,
  spec: WorkflowSpec,
): Promise<{ ok: true; id: string; name: string } | { ok: false; error: string }> {
  const limit = await agentLimitError(userId);
  if (limit) return { ok: false, error: limit };
  const built = buildGraphFromSpec(spec);
  if (!built.ok) return built;
  const name = spec.name.trim().slice(0, 80) || "Untitled workflow";
  const agent = await prisma.agent.create({
    data: {
      userId,
      name,
      description: (spec.description ?? "").trim().slice(0, 300),
      projectId: spec.projectId ?? null,
      graph: graphToJson(built.graph),
    },
    select: { id: true, name: true },
  });
  return { ok: true, id: agent.id, name: agent.name };
}

/** Find one of the user's agents by id or by (partial) name. */
export async function resolveAgentRef(userId: string, ref: string) {
  const agents = await prisma.agent.findMany({
    where: { userId },
    select: { id: true, name: true, description: true, graph: true, disabled: true, projectId: true },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  const wanted = ref.trim().toLowerCase();
  return (
    agents.find((a) => a.id === ref) ??
    agents.find((a) => a.name.toLowerCase() === wanted) ??
    agents.find((a) => a.name.toLowerCase().includes(wanted)) ??
    null
  );
}

/** A plain-words description of an agent's flow, for get_agent. */
export function describeGraph(name: string, graph: AgentGraph): string {
  const label = (n: GraphNode) => (n.data as { label?: string }).label || n.type;
  const lines = graph.nodes
    .filter((n) => n.type !== "tool")
    .map((n) => {
      let extra = "";
      if (n.type === "agent") {
        const tools = graph.edges
          .filter((e) => e.source === n.id && e.sourceHandle === HANDLES.tools)
          .map((e) => graph.nodes.find((t) => t.id === e.target))
          .map((t) => (t?.data as { toolId?: string })?.toolId ?? "tool")
          .join(", ");
        const prompt = (n.data as { systemPrompt?: string }).systemPrompt ?? "";
        extra = ` — prompt: "${prompt.slice(0, 160)}"${tools ? `; tools: ${tools}` : ""}`;
      } else if (n.type === "set") {
        const fields = (n.data as { fields?: { name: string; value: string }[] }).fields ?? [];
        extra = ` — sets ${fields.map((f) => `${f.name} = "${f.value.slice(0, 60)}"`).join(", ")}`;
      } else if (n.type === "if") {
        const d = n.data as { source: string; operator: string; value: string };
        extra = ` — if ${d.source} ${d.operator} "${d.value}"`;
      } else if (n.type === "code") {
        extra = ` — code: "${((n.data as { code?: string }).code ?? "").slice(0, 120)}"`;
      } else if (n.type === "approval") {
        extra = ` — asks: "${(n.data as { message?: string }).message ?? ""}"`;
      }
      return `- [${n.id}] ${n.type} "${label(n)}"${extra}`;
    });
  const flows = graph.edges
    .filter((e) => e.targetHandle !== HANDLES.tools && e.sourceHandle !== HANDLES.tools)
    .map((e) => {
      const branch = e.sourceHandle && e.sourceHandle !== HANDLES.out ? ` (${e.sourceHandle})` : "";
      return `${e.source}${branch} -> ${e.target}`;
    });
  return `Agent "${name}" steps:\n${lines.join("\n")}\nFlow: ${flows.join("; ")}`;
}

export interface UpdateAgentChanges {
  name?: string;
  description?: string;
  system_prompt?: string;
  workflow?: WorkflowSpec;
}

/** Edit an existing agent: rename, re-describe, change the agent step's prompt, or replace the whole flow. */
export async function updateAgentFromSpec(
  userId: string,
  ref: string,
  changes: UpdateAgentChanges,
): Promise<{ ok: true; id: string; name: string } | { ok: false; error: string }> {
  const agent = await resolveAgentRef(userId, ref);
  if (!agent) return { ok: false, error: `No agent matches "${ref}". Ask the user which agent they mean.` };

  const data: { name?: string; description?: string; graph?: ReturnType<typeof graphToJson> } = {};
  if (changes.name?.trim()) data.name = changes.name.trim().slice(0, 80);
  if (changes.description !== undefined) data.description = changes.description.trim().slice(0, 300);

  if (changes.workflow) {
    const built = buildGraphFromSpec({ ...changes.workflow, name: changes.workflow.name || agent.name });
    if (!built.ok) return built;
    data.graph = graphToJson(built.graph);
  } else if (changes.system_prompt) {
    const graph = parseAgentGraph(agent.graph);
    if (!graph) return { ok: false, error: "This agent's saved flow is invalid. It needs to be fixed in the builder first." };
    const agentNode = graph.nodes.find((n) => n.type === "agent");
    if (!agentNode) return { ok: false, error: "This workflow has no Agent step to change the prompt of." };
    (agentNode.data as { systemPrompt: string }).systemPrompt = changes.system_prompt.slice(0, 20_000);
    data.graph = graphToJson(graph);
  }

  if (Object.keys(data).length === 0) return { ok: false, error: "Nothing to change — say what should be different." };
  const updated = await prisma.agent.update({
    where: { id: agent.id },
    data,
    select: { id: true, name: true },
  });
  return { ok: true, id: updated.id, name: updated.name };
}
