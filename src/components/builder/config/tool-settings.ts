import type { AgentGraph, ToolNodeData } from "@/lib/agents/schema";
import { getToolCatalogEntry, type ToolConfigField } from "@/lib/tools/catalog";

/**
 * Number settings of tools (timeouts, limits, digits...) are free-form inputs,
 * and the schema stores tool config as plain JSON. These helpers keep every
 * number inside the range the catalog declares for it, so a typo like a 0 ms
 * timeout can't reach the runtime.
 */

type NumberField = Extract<ToolConfigField, { type: "number" }>;

/**
 * Clamp a value to the field's min/max (rounded when the step is a whole
 * number). Empty input stays `undefined`, which means "use the tool's default".
 */
export function clampNumberSetting(field: NumberField, value: unknown): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const n = Number(value);
  if (!Number.isFinite(n)) return undefined;
  let next = n;
  if (field.min !== undefined) next = Math.max(field.min, next);
  if (field.max !== undefined) next = Math.min(field.max, next);
  return Number.isInteger(field.step ?? 1) ? Math.round(next) : next;
}

/** The tool's data with every number setting clamped. Returns the same object when nothing changed. */
export function clampToolData(data: ToolNodeData): ToolNodeData {
  const fields = getToolCatalogEntry(data.toolId)?.fields ?? [];
  let config = data.config;
  for (const field of fields) {
    if (field.type !== "number" || config[field.key] === undefined) continue;
    const value = clampNumberSetting(field, config[field.key]);
    if (value !== config[field.key]) config = { ...config, [field.key]: value };
  }
  return config === data.config ? data : { ...data, config };
}

/** The graph with every tool's number settings clamped. Returns the same object when nothing changed. */
export function clampGraphToolSettings(graph: AgentGraph): AgentGraph {
  let changed = false;
  const nodes = graph.nodes.map((node) => {
    if (node.type !== "tool") return node;
    const data = clampToolData(node.data);
    if (data === node.data) return node;
    changed = true;
    return { ...node, data };
  });
  return changed ? { ...graph, nodes } : graph;
}
