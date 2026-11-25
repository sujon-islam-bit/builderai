import "server-only";

import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID, scryptSync } from "node:crypto";
import { createContext, Script } from "node:vm";
import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import {
  HANDLES,
  type CryptoNodeData,
  type DedupeNodeData,
  type FilterCondition,
  type FilterNodeData,
  type GraphNode,
  type HtmlNodeData,
  type LimitNodeData,
  type MarkdownNodeData,
  type RenamekeysNodeData,
  type SortNodeData,
  type SplitoutNodeData,
  type XmlNodeData,
} from "@/lib/agents/schema";
import type { RunStateType, RunStateUpdate } from "../state";
import { emitter } from "./agent-node";
import { fieldValue, renderTemplate, sourceText } from "./logic-nodes";

/**
 * Data transformation blocks (clone item 3, panels studied from n8n
 * 2026-11-25): Filter, Limit, Remove Duplicates, Split Out, Sort, Rename
 * Keys, HTML, Markdown, XML and Crypto. Items are the JSON array (or single
 * object) in the node's input text — the same convention as Summarize;
 * primitive array elements are wrapped as { "value": … } so field-based
 * operations still apply. Deliberate differences from n8n are logged in
 * GOAL.md (Filter's discarded set, the Crypto credential, option subsets).
 */

/* — shared item plumbing — */

export function parseItems(raw: string, label: string): Record<string, unknown>[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.trim());
  } catch {
    throw new Error(`"${label}" needs its input to be JSON items (a list like [{"name": "A"}, {"name": "B"}]). Connect a step that outputs JSON, or put JSON in the input.`);
  }
  const wrap = (x: unknown): Record<string, unknown> =>
    x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : { value: x };
  if (Array.isArray(parsed)) return parsed.map(wrap);
  if (parsed && typeof parsed === "object") return [parsed as Record<string, unknown>];
  return [{ value: parsed }];
}

const itemsOut = (items: Record<string, unknown>[]) => JSON.stringify(items);

function linearNode(
  spec: { nodeId: string; kind: GraphNode["type"]; label: string; source: "text" | "input" | "last_output" | "var"; varName: string },
  run: (items: Record<string, unknown>[], raw: string) => string,
) {
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId: spec.nodeId, nodeType: spec.kind, label: spec.label });
    const raw = sourceText(state, spec.source, spec.varName);
    const output = run(parseItems(raw, spec.label), raw);
    emit({ type: "node_end", nodeId: spec.nodeId });
    return { outputs: { [spec.nodeId]: output }, text: output, lastOutput: output };
  };
}

/** For the text-in/text-out nodes (Markdown, XML, Crypto, HTML template/table). */
function textNode(
  spec: { nodeId: string; kind: GraphNode["type"]; label: string; source: "text" | "input" | "last_output" | "var"; varName: string },
  run: (raw: string, state: RunStateType) => string,
) {
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId: spec.nodeId, nodeType: spec.kind, label: spec.label });
    const output = run(sourceText(state, spec.source, spec.varName), state);
    emit({ type: "node_end", nodeId: spec.nodeId });
    return { outputs: { [spec.nodeId]: output }, text: output, lastOutput: output };
  };
}

/* — Limit — */

export function limitItems(items: Record<string, unknown>[], data: LimitNodeData) {
  return data.keep === "last" ? items.slice(-data.maxItems) : items.slice(0, data.maxItems);
}

export function createLimitNode(spec: { nodeId: string; data: LimitNodeData }) {
  const { nodeId, data } = spec;
  return linearNode({ nodeId, kind: "limit", label: data.label, source: data.source, varName: data.varName },
    (items) => itemsOut(limitItems(items, data)));
}

export function createDedupeNode(spec: { nodeId: string; data: DedupeNodeData }) {
  const { nodeId, data } = spec;
  return linearNode({ nodeId, kind: "dedupe", label: data.label, source: data.source, varName: data.varName },
    (items) => itemsOut(dedupeItems(items, data)));
}

export function createSplitoutNode(spec: { nodeId: string; data: SplitoutNodeData }) {
  const { nodeId, data } = spec;
  return linearNode({ nodeId, kind: "splitout", label: data.label, source: data.source, varName: data.varName },
    (items) => itemsOut(splitOutItems(items, data)));
}

export function createSortNode(spec: { nodeId: string; data: SortNodeData }) {
  const { nodeId, data } = spec;
  return linearNode({ nodeId, kind: "sort", label: data.label, source: data.source, varName: data.varName },
    (items) => {
      if (data.mode === "random") return itemsOut([...items].sort(() => Math.random() - 0.5));
      if (data.mode === "code") return itemsOut(sortItemsCode(items, data.code, data.label));
      return itemsOut(sortItemsSimple(items, data));
    });
}

export function createRenamekeysNode(spec: { nodeId: string; data: RenamekeysNodeData }) {
  const { nodeId, data } = spec;
  return linearNode({ nodeId, kind: "renamekeys", label: data.label, source: data.source, varName: data.varName },
    (items) => itemsOut(renameKeysInItems(items, data)));
}


/* — Filter — */

function asComparable(v: unknown, convertTypes: boolean): unknown {
  if (convertTypes && typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return v;
}

export function evalFieldCondition(cond: FilterCondition, item: Record<string, unknown>, ignoreCase: boolean, convertTypes: boolean): boolean {
  const raw = fieldValue(item, cond.field, true);
  const v = asComparable(raw, convertTypes);
  const target = asComparable(cond.value, convertTypes);
  const s = (x: unknown) => {
    const t = x === undefined || x === null ? "" : typeof x === "object" ? JSON.stringify(x) : String(x);
    return ignoreCase ? t.toLowerCase() : t;
  };
  switch (cond.operator) {
    case "exists": return raw !== undefined;
    case "not_exists": return raw === undefined;
    case "empty": return raw === undefined || raw === null || raw === "" || (Array.isArray(raw) && raw.length === 0);
    case "not_empty": return !(raw === undefined || raw === null || raw === "" || (Array.isArray(raw) && raw.length === 0));
    case "equals": return typeof v === "number" && typeof target === "number" ? v === target : s(v) === s(target);
    case "not_equals": return !(typeof v === "number" && typeof target === "number" ? v === target : s(v) === s(target));
    case "contains": return Array.isArray(v) ? v.some((x) => s(x) === s(target)) : s(v).includes(s(target));
    case "not_contains": return Array.isArray(v) ? !v.some((x) => s(x) === s(target)) : !s(v).includes(s(target));
    case "starts_with": return s(v).startsWith(s(target));
    case "not_starts_with": return !s(v).startsWith(s(target));
    case "ends_with": return s(v).endsWith(s(target));
    case "not_ends_with": return !s(v).endsWith(s(target));
    case "regex": case "not_regex": {
      let re: RegExp;
      try { re = new RegExp(cond.value, ignoreCase ? "i" : ""); } catch { return false; }
      const hit = re.test(raw === undefined || raw === null ? "" : String(raw));
      return cond.operator === "regex" ? hit : !hit;
    }
    case "gt": case "lt": case "gte": case "lte": {
      const a = Number(v); const b = Number(target);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
      return cond.operator === "gt" ? a > b : cond.operator === "lt" ? a < b : cond.operator === "gte" ? a >= b : a <= b;
    }
    case "is_true": return v === true || v === "true";
    case "is_false": return v === false || v === "false";
    case "len_equals": case "len_not_equals": case "len_gt": case "len_lt": case "len_gte": case "len_lte": {
      const len = Array.isArray(v) || typeof v === "string" ? v.length : undefined;
      const b = Number(target);
      if (len === undefined || !Number.isFinite(b)) return false;
      return cond.operator === "len_equals" ? len === b : cond.operator === "len_not_equals" ? len !== b
        : cond.operator === "len_gt" ? len > b : cond.operator === "len_lt" ? len < b
        : cond.operator === "len_gte" ? len >= b : len <= b;
    }
  }
}

export function filterItems(items: Record<string, unknown>[], data: FilterNodeData) {
  const kept: Record<string, unknown>[] = [];
  const discarded: Record<string, unknown>[] = [];
  for (const item of items) {
    const results = data.conditions.map((c) => evalFieldCondition(c, item, data.ignoreCase, data.convertTypes));
    const pass = data.combinator === "or" ? results.some(Boolean) : results.every(Boolean);
    (pass ? kept : discarded).push(item);
  }
  return { kept, discarded };
}

export function createFilterNode(spec: { nodeId: string; data: FilterNodeData }) {
  const { nodeId, data } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "filter", label: data.label });
    const items = parseItems(sourceText(state, data.source, data.varName), data.label);
    const { kept, discarded } = filterItems(items, data);
    // Our engine carries one text stream per run: the taken branch's items
    // flow on as the text; both sets are also stored in variables so either
    // branch can read the other set with source = variable.
    const handle = kept.length > 0 || discarded.length === 0 ? HANDLES.kept : HANDLES.discarded;
    const output = itemsOut(handle === HANDLES.kept ? kept : discarded);
    emit({ type: "notice", level: "info", nodeId, message: `Kept ${kept.length} item(s), discarded ${discarded.length}. Both sets are saved as the variables "kept-${nodeId}" and "discarded-${nodeId}".` });
    emit({ type: "route", nodeId, routeId: handle, routeLabel: handle === HANDLES.kept ? "Kept" : "Discarded" });
    emit({ type: "node_end", nodeId });
    return {
      branchChoice: { [nodeId]: handle },
      outputs: { [nodeId]: output },
      text: output,
      lastOutput: output,
      vars: { [`discarded-${nodeId}`]: itemsOut(discarded), [`kept-${nodeId}`]: itemsOut(kept) },
    };
  };
}

/* — Remove Duplicates — */

export function dedupeItems(items: Record<string, unknown>[], data: DedupeNodeData) {
  const fields = data.fields.split(",").map((f) => f.trim()).filter(Boolean);
  const keyOf = (item: Record<string, unknown>): string => {
    if (data.compare === "selected") return JSON.stringify(fields.map((f) => fieldValue(item, f, true) ?? null));
    if (data.compare === "except") {
      const rest: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(item)) if (!fields.includes(k)) rest[k] = v;
      return JSON.stringify(rest);
    }
    return JSON.stringify(item);
  };
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = keyOf(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/* — Split Out — */

export function splitOutItems(items: Record<string, unknown>[], data: SplitoutNodeData) {
  const out: Record<string, unknown>[] = [];
  const includeFields = data.includeFields.split(",").map((f) => f.trim()).filter(Boolean);
  for (const item of items) {
    const arr = fieldValue(item, data.field, !data.disableDotNotation);
    if (!Array.isArray(arr)) continue;
    for (const el of arr) {
      const row: Record<string, unknown> = {};
      if (data.include === "all") Object.assign(row, item);
      if (data.include === "selected") for (const f of includeFields) row[f] = fieldValue(item, f, !data.disableDotNotation);
      if (data.include === "all") delete row[data.field];
      const dest = data.destinationField || data.field;
      row[dest] = el && typeof el === "object" && !Array.isArray(el) ? el : el;
      if (el && typeof el === "object" && !Array.isArray(el) && data.include === "none" && !data.destinationField) {
        out.push(el as Record<string, unknown>);
      } else {
        out.push(row);
      }
    }
  }
  return out;
}

/* — Sort — */

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === undefined || a === null) return -1;
  if (b === undefined || b === null) return 1;
  const na = Number(a); const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb) && String(a).trim() !== "" && String(b).trim() !== "") return na - nb;
  return String(a) < String(b) ? -1 : 1;
}

export function sortItemsSimple(items: Record<string, unknown>[], data: SortNodeData) {
  const fields = data.fields.filter((f) => f.field.trim());
  return [...items].sort((x, y) => {
    for (const f of fields) {
      const c = compareValues(fieldValue(x, f.field, !data.disableDotNotation), fieldValue(y, f.field, !data.disableDotNotation));
      if (c !== 0) return f.order === "desc" ? -c : c;
    }
    return 0;
  });
}

export function sortItemsCode(items: Record<string, unknown>[], code: string, label: string) {
  if (items.length > 200) throw new Error(`Sort step "${label}": Code mode supports up to 200 items.`);
  const script = new Script(`(function () {\n${code}\n})()`);
  return [...items].sort((a, b) => {
    const sandbox: Record<string, unknown> = { a, b };
    const context = createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
    const result = script.runInContext(context, { timeout: 200 });
    const n = Number(result);
    return Number.isFinite(n) ? n : 0;
  });
}

/* — Rename Keys — */

function renameDeep(value: unknown, regexes: RenamekeysNodeData["regexes"], depth: number): unknown {
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => renameDeep(v, regexes, depth));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    let key = k;
    for (const r of regexes) {
      if (r.maxDepth !== -1 && depth > r.maxDepth) continue;
      try { key = key.replace(new RegExp(r.pattern, r.caseInsensitive ? "gi" : "g"), r.replace); } catch { /* invalid regex: skip */ }
    }
    out[key] = renameDeep(v, regexes, depth + 1);
  }
  return out;
}

export function renameKeysInItems(items: Record<string, unknown>[], data: RenamekeysNodeData) {
  return items.map((item) => {
    let row: Record<string, unknown> = { ...item };
    for (const k of data.keys) {
      if (!k.current || !k.new || !(k.current in row)) continue;
      const next: Record<string, unknown> = {};
      for (const [key, v] of Object.entries(row)) next[key === k.current ? k.new : key] = v;
      row = next;
    }
    if (data.regexes.length > 0) row = renameDeep(row, data.regexes, 0) as Record<string, unknown>;
    return row;
  });
}

/* — HTML — */

interface HtmlEl {
  tag: string;
  attrs: Record<string, string>;
  children: (HtmlEl | string)[];
}

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

export function parseHtml(html: string): HtmlEl {
  const root: HtmlEl = { tag: "#root", attrs: {}, children: [] };
  const stack: HtmlEl[] = [root];
  const tokenRe = /<!--[\s\S]*?-->|<[^>]+>|[^<]+/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html)) !== null) {
    const tok = m[0];
    if (tok.startsWith("<!--")) continue;
    if (tok.startsWith("</")) {
      const name = tok.slice(2, -1).trim().toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === name) { stack.length = i; break; }
      }
      continue;
    }
    if (tok.startsWith("<")) {
      const inner = tok.slice(1, -1).trim();
      const selfClose = inner.endsWith("/");
      const body = selfClose ? inner.slice(0, -1).trim() : inner;
      const spaceAt = body.search(/\s/);
      const tag = (spaceAt === -1 ? body : body.slice(0, spaceAt)).toLowerCase();
      if (!tag || tag.startsWith("!")) continue;
      const attrs: Record<string, string> = {};
      const attrRe = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
      const attrText = spaceAt === -1 ? "" : body.slice(spaceAt + 1);
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(attrText)) !== null) attrs[am[1].toLowerCase()] = am[2] ?? am[3] ?? am[4] ?? "";
      const el: HtmlEl = { tag, attrs, children: [] };
      stack[stack.length - 1].children.push(el);
      if (!selfClose && !VOID_TAGS.has(tag)) stack.push(el);
      continue;
    }
    stack[stack.length - 1].children.push(tok);
  }
  return root;
}

function elText(el: HtmlEl): string {
  return el.children.map((c) => (typeof c === "string" ? c : elText(c))).join("");
}

function elHtml(el: HtmlEl): string {
  return el.children.map((c) => (typeof c === "string" ? c : serializeEl(c))).join("");
}

function serializeEl(el: HtmlEl): string {
  const attrs = Object.entries(el.attrs).map(([k, v]) => ` ${k}="${v}"`).join("");
  if (VOID_TAGS.has(el.tag)) return `<${el.tag}${attrs}>`;
  return `<${el.tag}${attrs}>${elHtml(el)}</${el.tag}>`;
}

/** One compound selector part: tag, .class, #id in any combination. */
function matchesCompound(el: HtmlEl, part: string): boolean {
  const tagMatch = part.match(/^[a-zA-Z][\w-]*/);
  if (tagMatch && el.tag !== tagMatch[0].toLowerCase()) return false;
  const idMatch = part.match(/#([\w-]+)/);
  if (idMatch && el.attrs.id !== idMatch[1]) return false;
  const classes = [...part.matchAll(/\.([\w-]+)/g)].map((x) => x[1]);
  const have = (el.attrs.class ?? "").split(/\s+/);
  return classes.every((c) => have.includes(c));
}

function queryAll(root: HtmlEl, selector: string): HtmlEl[] {
  const parts = selector.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return [];
  let current: HtmlEl[] = [root];
  for (const part of parts) {
    const next: HtmlEl[] = [];
    const walk = (el: HtmlEl) => {
      for (const c of el.children) {
        if (typeof c === "string") continue;
        if (matchesCompound(c, part)) next.push(c);
        walk(c);
      }
    };
    for (const el of current) walk(el);
    current = next;
  }
  return current;
}

export function extractFromHtml(html: string, data: HtmlNodeData): Record<string, unknown>[] {
  const root = parseHtml(html);
  const row: Record<string, unknown> = {};
  for (const v of data.values) {
    if (!v.key || !v.selector) continue;
    const found = queryAll(root, v.selector);
    const pick = (el: HtmlEl): string => {
      let out: string;
      if (v.returnValue === "attribute") out = el.attrs[v.attribute.toLowerCase()] ?? "";
      else if (v.returnValue === "html") out = elHtml(el);
      else if (v.returnValue === "value") out = el.attrs.value ?? elText(el);
      else out = elText(el);
      return data.trimValues ? out.trim() : out;
    };
    row[v.key] = v.returnArray ? found.map(pick) : found.length > 0 ? pick(found[0]) : "";
  }
  return [row];
}

const escapeHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function itemsToHtmlTable(items: Record<string, unknown>[], data: HtmlNodeData): string {
  const headers: string[] = [];
  for (const item of items) for (const k of Object.keys(item)) if (!headers.includes(k)) headers.push(k);
  const cap = (h: string) => (data.capitalizeHeaders ? h.charAt(0).toUpperCase() + h.slice(1) : h);
  const head = headers.map((h) => `<th>${escapeHtml(cap(h))}</th>`).join("");
  const rows = items.map((item) => `<tr>${headers.map((h) => `<td>${escapeHtml(item[h] === undefined || item[h] === null ? "" : typeof item[h] === "object" ? JSON.stringify(item[h]) : String(item[h]))}</td>`).join("")}</tr>`).join("");
  return `<table>${data.caption ? `<caption>${escapeHtml(data.caption)}</caption>` : ""}<thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

export function createHtmlNode(spec: { nodeId: string; data: HtmlNodeData }) {
  const { nodeId, data } = spec;
  if (data.operation === "table") {
    return linearNode({ nodeId, kind: "html", label: data.label, source: data.source, varName: data.varName },
      (items) => itemsToHtmlTable(items, data));
  }
  if (data.operation === "extract") {
    return linearNode({ nodeId, kind: "html", label: data.label, source: data.source, varName: data.varName },
      (items) => {
        const rows = items.map((item) => {
          const fieldVal = fieldValue(item, data.sourceField, true);
          const html = typeof fieldVal === "string" ? fieldVal : "";
          return extractFromHtml(html, data)[0];
        });
        return itemsOut(rows);
      });
  }
  return textNode({ nodeId, kind: "html", label: data.label, source: data.source, varName: data.varName },
    (_raw, state) => renderTemplate(data.html, state));
}

/* — Markdown — */

export function markdownToHtml(md: string): string {
  const esc = escapeHtml;
  const inline = (t: string): string => {
    let out = esc(t);
    out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
    out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img alt="$1" src="$2">');
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    return out;
  };
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) { buf.push(lines[i]); i++; }
      i++;
      out.push(`<pre><code>${esc(buf.join("\n"))}</code></pre>`);
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) { out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); i++; continue; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { out.push("<hr>"); i++; continue; }
    if (/^>\s?/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, "")); i++; }
      out.push(`<blockquote>${buf.map(inline).join("<br>")}</blockquote>`);
      continue;
    }
    if (/^\|.*\|$/.test(line.trim()) && i + 1 < lines.length && /^\|?[\s:|-]+\|?$/.test(lines[i + 1].trim()) && lines[i + 1].includes("-")) {
      const splitRow = (r: string) => r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) { rows.push(splitRow(lines[i])); i++; }
      out.push(`<table><thead><tr>${headers.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*+]\s+/, "")); i++; }
      out.push(`<ul>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</ul>`);
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+[.)]\s+/, "")); i++; }
      out.push(`<ol>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</ol>`);
      continue;
    }
    if (line.trim() === "") { i++; continue; }
    const buf: string[] = [line];
    i++;
    while (i < lines.length && lines[i].trim() !== "" && !/^(#{1,6}\s|```|>|\s*[-*+]\s|\s*\d+[.)]\s|\|)/.test(lines[i])) { buf.push(lines[i]); i++; }
    out.push(`<p>${inline(buf.join(" "))}</p>`);
  }
  return out.join("\n");
}

export function htmlToMarkdown(html: string): string {
  let s = html.replace(/\r\n/g, "\n");
  s = s.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
  s = s.replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, (_m, code: string) => `\n\n\`\`\`\n${code.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")}\n\`\`\`\n\n`);
  s = s.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, lvl: string, t: string) => `\n\n${"#".repeat(Number(lvl))} ${t.trim()}\n\n`);
  s = s.replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, "[$2]($1)");
  s = s.replace(/<img[^>]*alt="([^"]*)"[^>]*src="([^"]*)"[^>]*>/gi, "![$1]($2)");
  s = s.replace(/<img[^>]*src="([^"]*)"[^>]*>/gi, "![]($1)");
  s = s.replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, "**$2**");
  s = s.replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, "*$2*");
  s = s.replace(/<del>([\s\S]*?)<\/del>/gi, "~~$1~~");
  s = s.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`");
  s = s.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "- $1\n");
  s = s.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, t: string) => `\n\n${t.trim().split("\n").map((l) => `> ${l}`).join("\n")}\n\n`);
  s = s.replace(/<hr[^>]*>/gi, "\n\n---\n\n");
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<\/p>/gi, "\n\n").replace(/<p[^>]*>/gi, "");
  s = s.replace(/<[^>]+>/g, "");
  s = s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  return s.replace(/\n{3,}/g, "\n\n").trim();
}

export function createMarkdownNode(spec: { nodeId: string; data: MarkdownNodeData }) {
  const { nodeId, data } = spec;
  return textNode({ nodeId, kind: "markdown", label: data.label, source: data.source, varName: data.varName },
    (raw) => (data.mode === "markdownToHtml" ? markdownToHtml(raw) : htmlToMarkdown(raw)));
}

/* — XML — */

interface XmlEl { name: string; attrs: Record<string, string>; children: XmlEl[]; text: string }

function parseXml(xml: string): XmlEl {
  const src = xml.replace(/<\?[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  const root: XmlEl = { name: "#root", attrs: {}, children: [], text: "" };
  const stack: XmlEl[] = [root];
  const tokenRe = /<!\[CDATA\[([\s\S]*?)\]\]>|<[^>]+>|[^<]+/g;
  let m: RegExpExecArray | null;
  const decode = (t: string) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  while ((m = tokenRe.exec(src)) !== null) {
    const tok = m[0];
    if (m[1] !== undefined) { stack[stack.length - 1].text += m[1]; continue; }
    if (tok.startsWith("</")) {
      const name = tok.slice(2, -1).trim();
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].name === name) { stack.length = i; break; }
      continue;
    }
    if (tok.startsWith("<")) {
      if (tok.startsWith("<!")) continue;
      const inner = tok.slice(1, -1).trim();
      const selfClose = inner.endsWith("/");
      const body = selfClose ? inner.slice(0, -1).trim() : inner;
      const spaceAt = body.search(/\s/);
      const name = spaceAt === -1 ? body : body.slice(0, spaceAt);
      const attrs: Record<string, string> = {};
      const attrRe = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let am: RegExpExecArray | null;
      const attrText = spaceAt === -1 ? "" : body.slice(spaceAt + 1);
      while ((am = attrRe.exec(attrText)) !== null) attrs[am[1]] = decode(am[2] ?? am[3] ?? "");
      const el: XmlEl = { name, attrs, children: [], text: "" };
      stack[stack.length - 1].children.push(el);
      if (!selfClose) stack.push(el);
      continue;
    }
    stack[stack.length - 1].text += decode(tok);
  }
  const first = root.children[0];
  if (!first) throw new Error("No XML element found in the input.");
  return first;
}

function xmlElToJson(el: XmlEl, data: XmlNodeData): unknown {
  const text = el.text.trim();
  if (el.children.length === 0 && Object.keys(el.attrs).length === 0) return text;
  const obj: Record<string, unknown> = {};
  if (Object.keys(el.attrs).length > 0) obj[data.attributeKey] = { ...el.attrs };
  const grouped = new Map<string, unknown[]>();
  for (const child of el.children) {
    const v = xmlElToJson(child, data);
    const list = grouped.get(child.name) ?? [];
    list.push(v);
    grouped.set(child.name, list);
  }
  for (const [name, list] of grouped) obj[name] = list.length === 1 ? list[0] : list;
  if (text) obj[data.charKey] = text;
  return obj;
}

export function xmlToJsonText(xml: string, data: XmlNodeData): string {
  const rootEl = parseXml(xml);
  return JSON.stringify({ [rootEl.name]: xmlElToJson(rootEl, data) }, null, 2);
}

function jsonToXmlEl(name: string, value: unknown, data: XmlNodeData): string {
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (value === null || value === undefined) return `<${name}/>`;
  if (Array.isArray(value)) return value.map((v) => jsonToXmlEl(name, v, data)).join("");
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    let attrs = "";
    const attrObj = obj[data.attributeKey] as Record<string, unknown> | undefined;
    if (attrObj && typeof attrObj === "object") {
      attrs = Object.entries(attrObj).map(([k, v]) => ` ${k}="${esc(String(v))}"`).join("");
    }
    let inner = "";
    for (const [k, v] of Object.entries(obj)) {
      if (k === data.attributeKey) continue;
      if (k === data.charKey) { inner += esc(String(v)); continue; }
      inner += jsonToXmlEl(k, v, data);
    }
    return inner ? `<${name}${attrs}>${inner}</${name}>` : `<${name}${attrs}/>`;
  }
  return `<${name}>${esc(String(value))}</${name}>`;
}

export function jsonTextToXml(raw: string, data: XmlNodeData, label: string): string {
  let parsed: unknown;
  try { parsed = JSON.parse(raw.trim()); } catch {
    throw new Error(`XML step "${label}": JSON to XML needs JSON input.`);
  }
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    const entries = Object.entries(parsed as Record<string, unknown>);
    if (entries.length === 1) return jsonToXmlEl(entries[0][0], entries[0][1], data);
  }
  return jsonToXmlEl(data.rootName, parsed, data);
}

export function createXmlNode(spec: { nodeId: string; data: XmlNodeData }) {
  const { nodeId, data } = spec;
  return textNode({ nodeId, kind: "xml", label: data.label, source: data.source, varName: data.varName },
    (raw) => (data.mode === "xmlToJson" ? xmlToJsonText(raw, data) : jsonTextToXml(raw, data, data.label)));
}

/* — Crypto — */

const HASH_MAP: Record<CryptoNodeData["hashType"], string> = {
  md5: "md5", sha1: "sha1", sha256: "sha256", sha384: "sha384", sha512: "sha512",
  "sha3-256": "sha3-256", "sha3-384": "sha3-384", "sha3-512": "sha3-512",
};

export function cryptoRun(raw: string, data: CryptoNodeData): string {
  switch (data.action) {
    case "hash":
      return createHash(HASH_MAP[data.hashType]).update(raw, "utf8").digest(data.encoding);
    case "hmac": {
      if (!data.secret) throw new Error("Crypto (Hmac): enter the secret key in the node's settings.");
      return createHmac(HASH_MAP[data.hashType], data.secret).update(raw, "utf8").digest(data.encoding);
    }
    case "generate": {
      if (data.generateType === "uuid") return randomUUID();
      const bytes = randomBytes(Math.max(8, Math.ceil(data.length * 0.75)));
      if (data.generateType === "hex") return bytes.toString("hex").slice(0, data.length);
      if (data.generateType === "base64") return bytes.toString("base64").slice(0, data.length);
      const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
      return Array.from(bytes).map((b) => alphabet[b % alphabet.length]).join("").slice(0, data.length);
    }
    case "encrypt": {
      if (!data.secret) throw new Error("Crypto (Encrypt): enter a passphrase in the node's settings.");
      const salt = randomBytes(16);
      const key = scryptSync(data.secret, salt, 32);
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const enc = Buffer.concat([cipher.update(raw, "utf8"), cipher.final()]);
      const tag = cipher.getAuthTag();
      return Buffer.concat([salt, iv, tag, enc]).toString("base64");
    }
    case "decrypt": {
      if (!data.secret) throw new Error("Crypto (Decrypt): enter the passphrase in the node's settings.");
      try {
        const buf = Buffer.from(raw.trim(), "base64");
        const salt = buf.subarray(0, 16); const iv = buf.subarray(16, 28); const tag = buf.subarray(28, 44); const enc = buf.subarray(44);
        const key = scryptSync(data.secret, salt, 32);
        const decipher = createDecipheriv("aes-256-gcm", key, iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
      } catch {
        throw new Error("Crypto (Decrypt): could not decrypt — wrong passphrase or the data was not encrypted by this node.");
      }
    }
  }
}

export function createCryptoNode(spec: { nodeId: string; data: CryptoNodeData }) {
  const { nodeId, data } = spec;
  return textNode({ nodeId, kind: "crypto", label: data.label, source: data.source, varName: data.varName },
    (raw) => cryptoRun(raw, data));
}
