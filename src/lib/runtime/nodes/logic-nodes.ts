import "server-only";

import { createContext, Script } from "node:vm";
import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import {
  HANDLES,
  type AggregateNodeData,
  type ApprovalNodeData,
  type CodeNodeData,
  type ConditionOperator,
  type DatetimeNodeData,
  type IfNodeData,
  type LoopNodeData,
  type SetNodeData,
  type StopNodeData,
  type SwitchNodeData,
  type TextSource,
  type WaitNodeData,
} from "@/lib/agents/schema";
import { RunAbortedError } from "../anthropic";
import type { RunStateType, RunStateUpdate } from "../state";
import type { RuntimeContext } from "../types";
import { emitter } from "./agent-node";

/**
 * Logic blocks (customization Batch 1): plain-data steps that run without an
 * AI call — If, Switch, Set, Code, Wait, Loop, Date & Time, Merge, No
 * Operation and Stop. They read and rewrite the run's working text
 * (`state.text`, falling back to the original input) and named variables.
 */

const preview = (text: string, max = 120) => (text.length > max ? `${text.slice(0, max)}…` : text);

/** The text a condition, loop or transform reads, per its source setting. */
export function sourceText(state: RunStateType, source: TextSource, varName = ""): string {
  switch (source) {
    case "input":
      return state.input;
    case "last_output":
      return state.lastOutput;
    case "var":
      return state.vars[varName] ?? "";
    case "text":
    default:
      return state.text || state.input;
  }
}

/** One comparison. Text matching is case-insensitive except equals, which
 * compares exactly (after trimming). Number comparisons use numbers when
 * both sides parse as numbers, and fall back to text order otherwise. */
export function evalCondition(operator: ConditionOperator, text: string, value: string): boolean {
  const hay = text.toLowerCase();
  const needle = value.toLowerCase();
  switch (operator) {
    case "contains":
      return hay.includes(needle);
    case "not_contains":
      return !hay.includes(needle);
    case "equals":
      return text.trim() === value.trim();
    case "not_equals":
      return text.trim() !== value.trim();
    case "starts_with":
      return hay.startsWith(needle);
    case "ends_with":
      return hay.endsWith(needle);
    case "is_empty":
      return text.trim() === "";
    case "is_not_empty":
      return text.trim() !== "";
    case "greater_than":
    case "less_than": {
      const a = Number(text.trim());
      const b = Number(value.trim());
      if (text.trim() !== "" && value.trim() !== "" && Number.isFinite(a) && Number.isFinite(b)) {
        return operator === "greater_than" ? a > b : a < b;
      }
      return operator === "greater_than" ? text > value : text < value;
    }
  }
}

/** {{input}}, {{text}}, {{lastOutput}} and {{varName}} placeholders. */
export function renderTemplate(template: string, state: RunStateType): string {
  const withUserVars = template.replace(
    /\{\{\s*\$?vars\.([A-Za-z0-9_.-]+)\s*\}\}/g,
    (_match, key: string) => state.userVars?.[key] ?? "",
  );
  return withUserVars.replace(/\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g, (_match, name: string) => {
    if (name === "input") return state.input;
    if (name === "text") return state.text || state.input;
    if (name === "lastOutput") return state.lastOutput;
    return state.vars[name] ?? "";
  });
}

/* — If — */

export function createIfNode(spec: { nodeId: string; data: IfNodeData }) {
  const { nodeId, data } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "if", label: data.label });
    const matched = evalCondition(data.operator, sourceText(state, data.source, data.varName), data.value);
    const handle = matched ? HANDLES.trueBranch : HANDLES.falseBranch;
    emit({ type: "route", nodeId, routeId: handle, routeLabel: matched ? "True" : "False" });
    emit({ type: "node_end", nodeId });
    return { branchChoice: { [nodeId]: handle } };
  };
}

/* — Switch — */

export function createSwitchNode(spec: { nodeId: string; data: SwitchNodeData }) {
  const { nodeId, data } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "switch", label: data.label });
    const text = sourceText(state, data.source, data.varName);
    const hit = data.cases.find((c) => evalCondition(c.operator, text, c.value));
    const handle = hit?.id ?? HANDLES.defaultRoute;
    emit({ type: "route", nodeId, routeId: handle, routeLabel: hit?.label ?? "Default" });
    emit({ type: "node_end", nodeId });
    return { branchChoice: { [nodeId]: handle } };
  };
}

/* — Set — */

export function createSetNode(spec: { nodeId: string; data: SetNodeData }) {
  const { nodeId, data } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "set", label: data.label });
    // Fields render one by one so a later field can use an earlier one.
    const vars: Record<string, string> = { ...state.vars };
    const view: RunStateType = { ...state, vars };
    for (const field of data.fields) {
      vars[field.name] = renderTemplate(field.value, view);
    }
    const update: RunStateUpdate = { vars };
    if (data.outputTemplate.trim()) {
      const text = renderTemplate(data.outputTemplate, view);
      update.text = text;
      update.lastOutput = text;
    }
    emit({
      type: "notice",
      level: "info",
      nodeId,
      message: `Set ${data.fields.map((f) => `${f.name} = ${preview(vars[f.name] ?? "", 40)}`).join(", ")}`,
    });
    emit({ type: "node_end", nodeId });
    return update;
  };
}

/* — Code — */

function resultToText(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function createCodeNode(spec: { nodeId: string; data: CodeNodeData; ctx: RuntimeContext }) {
  const { nodeId, data, ctx } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "code", label: data.label });
    if (ctx.signal.aborted) throw new RunAbortedError();

    const logs: string[] = [];
    const sandbox: Record<string, unknown> = {
      input: state.input,
      text: state.text || state.input,
      lastOutput: state.lastOutput,
      vars: { ...state.vars },
      output: undefined,
      console: {
        log: (...args: unknown[]) => logs.push(args.map((a) => resultToText(a) ?? "").join(" ")),
      },
    };
    let result: unknown;
    try {
      // A small sandbox: no require/process, no eval/Function inside, 1s cap.
      const context = createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
      result = new Script(`(function () {\n${data.code}\n})()`).runInContext(context, { timeout: 1000 });
    } catch (error) {
      throw new Error(`Code step "${data.label}" failed: ${error instanceof Error ? error.message : String(error)}`);
    }

    const update: RunStateUpdate = {};
    const vars: Record<string, string> = {};
    for (const [key, value] of Object.entries(sandbox.vars as Record<string, unknown>)) {
      const text = resultToText(value);
      if (text !== null) vars[key] = text;
    }
    if (Object.keys(vars).length > 0) update.vars = vars;
    const outText = resultToText(result) ?? resultToText(sandbox.output);
    if (outText !== null) {
      update.text = outText;
      update.lastOutput = outText;
    }
    if (logs.length > 0) {
      emit({ type: "notice", level: "info", nodeId, message: preview(logs.join("\n")) });
    }
    emit({ type: "node_end", nodeId });
    return update;
  };
}

/* — Wait — */

export function createWaitNode(spec: { nodeId: string; data: WaitNodeData; ctx: RuntimeContext }) {
  const { nodeId, data, ctx } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "wait", label: data.label });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, data.seconds * 1000);
      ctx.signal.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          reject(new RunAbortedError());
        },
        { once: true },
      );
    });
    emit({ type: "notice", level: "info", nodeId, message: `Waited ${data.seconds} second${data.seconds === 1 ? "" : "s"}.` });
    emit({ type: "node_end", nodeId });
    return {};
  };
}

/* — Loop — */

export function createLoopNode(spec: { nodeId: string; data: LoopNodeData }) {
  const { nodeId, data } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "loop", label: data.label });
    const existing = state.loopState[nodeId];

    if (!existing || existing.items.length === 0) {
      const items = sourceText(state, data.source)
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, data.maxItems);
      if (items.length === 0) {
        emit({ type: "notice", level: "warning", nodeId, message: "Nothing to loop over: the text has no lines." });
        emit({ type: "node_end", nodeId });
        return { branchChoice: { [nodeId]: HANDLES.loopDone } };
      }
      emit({ type: "notice", level: "info", nodeId, message: `Item 1 of ${items.length}: ${preview(items[0]!, 60)}` });
      emit({ type: "node_end", nodeId });
      return {
        loopState: { [nodeId]: { items, index: 0 } },
        text: items[0]!,
        branchChoice: { [nodeId]: HANDLES.loopBody },
      };
    }

    const next = existing.index + 1;
    if (next < existing.items.length) {
      emit({
        type: "notice",
        level: "info",
        nodeId,
        message: `Item ${next + 1} of ${existing.items.length}: ${preview(existing.items[next]!, 60)}`,
      });
      emit({ type: "node_end", nodeId });
      return {
        loopState: { [nodeId]: { items: existing.items, index: next } },
        text: existing.items[next]!,
        branchChoice: { [nodeId]: HANDLES.loopBody },
      };
    }

    emit({ type: "notice", level: "info", nodeId, message: `All ${existing.items.length} items done.` });
    emit({ type: "node_end", nodeId });
    return {
      loopState: { [nodeId]: { items: [], index: 0 } },
      branchChoice: { [nodeId]: HANDLES.loopDone },
    };
  };
}

/* — Date & Time — */

const UNIT_MS: Record<DatetimeNodeData["unit"], number> = {
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
  weeks: 604_800_000,
  months: 0, // calendar months are handled separately
};

export function formatDate(date: Date, format: DatetimeNodeData["format"]): string {
  switch (format) {
    case "iso":
      return date.toISOString();
    case "date":
      return date.toISOString().slice(0, 10);
    case "time":
      return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }).format(date);
    case "datetime":
      return `${date.toISOString().slice(0, 10)} ${formatDate(date, "time")}`;
    case "readable":
    default:
      return new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hourCycle: "h12",
        timeZone: "UTC",
      }).format(date);
  }
}

export function createDatetimeNode(spec: { nodeId: string; data: DatetimeNodeData }) {
  const { nodeId, data } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "datetime", label: data.label });

    let base = new Date();
    if (data.operation !== "now") {
      const parsed = new Date(sourceText(state, "text").trim());
      if (!Number.isNaN(parsed.getTime())) base = parsed;
      else if (data.operation === "format") {
        emit({ type: "notice", level: "warning", nodeId, message: "The flowing text is not a date, so it was left unchanged." });
        emit({ type: "node_end", nodeId });
        return {};
      }
    }
    if (data.operation === "add" || data.operation === "subtract") {
      const sign = data.operation === "add" ? 1 : -1;
      if (data.unit === "months") base.setUTCMonth(base.getUTCMonth() + sign * data.amount);
      else base = new Date(base.getTime() + sign * data.amount * UNIT_MS[data.unit]);
    }

    const text = formatDate(base, data.format);
    emit({ type: "notice", level: "info", nodeId, message: text });
    emit({ type: "node_end", nodeId });
    return { text, lastOutput: text };
  };
}

/* — Merge / No Operation: pass-through steps — */

export function createPassThroughNode(kind: "merge" | "noop", spec: { nodeId: string; label: string }) {
  const { nodeId, label } = spec;
  return async (_state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: kind, label });
    emit({ type: "node_end", nodeId });
    return {};
  };
}

/* — Stop — */

export function createStopNode(spec: { nodeId: string; data: StopNodeData }) {
  const { nodeId, data } = spec;
  return async (_state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "stop", label: data.label });
    const message = data.message.trim() || `Stopped at "${data.label}".`;
    emit({
      type: "notice",
      level: data.failRun ? "warning" : "info",
      nodeId,
      message: data.failRun ? `Run stopped with an error: ${message}` : `Run stopped here: ${message}`,
    });
    emit({ type: "node_end", nodeId });
    return {
      halted: { nodeId, message, fail: data.failRun },
      ...(data.message.trim() ? { lastOutput: data.message.trim() } : {}),
    };
  };
}

/* — Human approval — */

/**
 * Pauses the run: sets the `approval` state channel, which the caller turns
 * into an Inbox item plus a resumable state snapshot. The graph routes this
 * node straight to END for the first segment; the decision resumes the run
 * from the matching output (see compile.ts `resume` and lib/approvals.ts).
 */
export function createApprovalNode(spec: { nodeId: string; data: ApprovalNodeData }) {
  const { nodeId, data } = spec;
  return async (_state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "approval", label: data.label });
    const question = data.message.trim() || "Approve this step?";
    emit({
      type: "notice",
      level: "info",
      nodeId,
      message: "Waiting for approval — this run is paused. It continues from the Inbox.",
    });
    emit({ type: "approval_required", nodeId, label: data.label, question });
    emit({ type: "node_end", nodeId });
    return { approval: { nodeId, label: data.label, question } };
  };
}

/* — Summarize (data): group JSON items and aggregate fields, n8n-style — */

export function fieldValue(item: Record<string, unknown>, field: string, dotNotation: boolean): unknown {
  if (!field) return undefined;
  if (!dotNotation || !field.includes(".")) return item[field];
  let current: unknown = item;
  for (const part of field.split(".")) {
    if (current && typeof current === "object") current = (current as Record<string, unknown>)[part];
    else return undefined;
  }
  return current;
}

function aggregateValues(values: unknown[], aggregation: AggregateNodeData["fields"][number]["aggregation"]): unknown {
  switch (aggregation) {
    case "count":
      return values.length;
    case "countUnique":
      return new Set(values.map((v) => JSON.stringify(v))).size;
    case "append":
      return values;
    case "concatenate":
      return values.map((v) => String(v)).join(", ");
    case "sum":
    case "average":
    case "max":
    case "min": {
      const nums = values.map((v) => Number(v)).filter((n) => Number.isFinite(n));
      if (nums.length === 0) return null;
      if (aggregation === "sum") return nums.reduce((a, b) => a + b, 0);
      if (aggregation === "average") return nums.reduce((a, b) => a + b, 0) / nums.length;
      if (aggregation === "max") return Math.max(...nums);
      return Math.min(...nums);
    }
  }
}

export function summarizeItems(
  items: Record<string, unknown>[],
  data: AggregateNodeData,
): Record<string, unknown>[] {
  const splitFields = data.splitBy.split(",").map((f) => f.trim()).filter(Boolean);
  const groups = new Map<string, { keys: Record<string, unknown>; rows: Record<string, unknown>[] }>();
  for (const item of items) {
    const keys: Record<string, unknown> = {};
    let valid = true;
    for (const f of splitFields) {
      const v = fieldValue(item, f, !data.disableDotNotation);
      if (v === undefined || v === null || v === "") valid = false;
      keys[f] = v ?? null;
    }
    if (!valid && data.ignoreInvalid) continue;
    const groupKey = splitFields.length ? splitFields.map((f) => JSON.stringify(keys[f])).join("|") : "__all__";
    const group = groups.get(groupKey) ?? { keys, rows: [] };
    group.rows.push(item);
    groups.set(groupKey, group);
  }

  const out: Record<string, unknown>[] = [];
  for (const group of groups.values()) {
    const row: Record<string, unknown> = { ...group.keys };
    const seen = new Map<string, number>();
    for (const spec of data.fields) {
      const values = group.rows
        .map((r) => fieldValue(r, spec.field, !data.disableDotNotation))
        .filter((v) => spec.includeEmpty || (v !== undefined && v !== null && v !== ""));
      // Count with no field counts the items themselves.
      const value = spec.aggregation === "count" && !spec.field ? group.rows.length : aggregateValues(values, spec.aggregation);
      const baseKey = spec.field || "count";
      const seenCount = (seen.get(baseKey) ?? 0) + 1;
      seen.set(baseKey, seenCount);
      row[seenCount > 1 ? `${baseKey}_${spec.aggregation}` : baseKey] = value;
    }
    out.push(row);
  }
  return out;
}

export function createAggregateNode(spec: { nodeId: string; data: AggregateNodeData }) {
  const { nodeId, data } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "aggregate", label: data.label });
    const raw = sourceText(state, data.source, data.varName).trim();
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`Summarize step "${data.label}" needs its input to be JSON items (a list like [{"cost": 5}, {"cost": 3}]). Connect a step that outputs JSON, or put JSON in the input.`);
    }
    const items: Record<string, unknown>[] = Array.isArray(parsed)
      ? parsed.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x))
      : parsed && typeof parsed === "object"
        ? [parsed as Record<string, unknown>]
        : [];
    if (items.length === 0) {
      throw new Error(`Summarize step "${data.label}" found no items in its input.`);
    }
    const rows = summarizeItems(items, data);
    const output =
      data.outputFormat === "single" ? JSON.stringify(rows.length === 1 ? rows[0] : Object.assign({}, ...rows)) : JSON.stringify(rows);
    emit({ type: "node_end", nodeId });
    return { outputs: { [nodeId]: output }, text: output, lastOutput: output };
  };
}
