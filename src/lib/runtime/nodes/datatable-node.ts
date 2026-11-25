import "server-only";

import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import type { DatatableNodeData } from "@/lib/agents/schema";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type { RunStateType, RunStateUpdate } from "../state";
import type { RuntimeContext } from "../types";
import { emitter } from "./agent-node";
import { renderTemplate } from "./logic-nodes";

/**
 * Data Table node (n8n clone, item 4 remainder): reads and writes the
 * run owner's own data tables (Overview → Data tables). Get hands the rows
 * back as JSON items; Insert adds one row; Update/Delete work on the rows
 * matching one column = value filter (both refuse to run without a filter,
 * so a workflow can never rewrite a whole table by accident).
 */

interface ColumnDef {
  name: string;
  type: "string" | "number" | "boolean" | "date";
}

function coerce(value: string, type: ColumnDef["type"]): unknown {
  if (value === "") return null;
  if (type === "number") {
    const n = Number(value);
    return Number.isNaN(n) ? value : n;
  }
  if (type === "boolean") return value.trim().toLowerCase() === "true";
  return value;
}

function parseValues(text: string, state: RunStateType): { column: string; value: string }[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.includes("="))
    .map((line) => {
      const at = line.indexOf("=");
      return {
        column: line.slice(0, at).trim(),
        value: renderTemplate(line.slice(at + 1).trim(), state),
      };
    })
    .filter((v) => v.column !== "");
}

export function createDatatableNode(spec: { nodeId: string; data: DatatableNodeData; ctx: RuntimeContext }) {
  const { nodeId, data, ctx } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "datatable", label: data.label });
    const done = (output: string): RunStateUpdate => {
      emit({ type: "node_end", nodeId });
      return { outputs: { [nodeId]: output }, text: output, lastOutput: output };
    };

    if (!ctx.userId) throw new Error(`"${data.label}" needs a signed-in owner — this run has none.`);
    if (!data.tableId) throw new Error(`Pick a data table in the "${data.label}" block's settings first.`);
    const table = await prisma.dataTable.findFirst({
      where: { id: data.tableId, userId: ctx.userId },
      include: { _count: { select: { rows: true } } },
    });
    if (!table) throw new Error(`The data table chosen in "${data.label}" no longer exists.`);
    const columns = (Array.isArray(table.columns) ? table.columns : []) as unknown as ColumnDef[];
    const columnType = (name: string) => columns.find((c) => c.name === name)?.type ?? "string";

    const filterValue = renderTemplate(data.filterValue, state);
    const hasFilter = data.filterColumn.trim() !== "";
    const matches = (rowData: Record<string, unknown>) =>
      !hasFilter || String(rowData[data.filterColumn] ?? "") === filterValue;

    if (data.operation === "get") {
      const rows = await prisma.dataTableRow.findMany({
        where: { tableId: table.id },
        orderBy: { createdAt: "asc" },
        take: 5000,
      });
      const picked = rows
        .map((r) => (r.data ?? {}) as Record<string, unknown>)
        .filter(matches)
        .slice(0, data.limit);
      return done(JSON.stringify(picked));
    }

    if (data.operation === "insert") {
      const values = parseValues(data.valuesText, state);
      if (values.length === 0) throw new Error(`Add at least one "column = value" line in the "${data.label}" block.`);
      const rowData: Record<string, unknown> = {};
      for (const col of columns) rowData[col.name] = null;
      for (const v of values) rowData[v.column] = coerce(v.value, columnType(v.column));
      await prisma.dataTableRow.create({ data: { tableId: table.id, data: rowData as Prisma.InputJsonValue } });
      return done(JSON.stringify(rowData));
    }

    if (!hasFilter) {
      throw new Error(
        `Set a filter column in the "${data.label}" block — ${data.operation === "update" ? "updating" : "deleting"} every row is not allowed.`,
      );
    }
    const rows = await prisma.dataTableRow.findMany({ where: { tableId: table.id } });
    const targets = rows.filter((r) => matches((r.data ?? {}) as Record<string, unknown>));

    if (data.operation === "delete") {
      if (targets.length > 0) {
        await prisma.dataTableRow.deleteMany({ where: { id: { in: targets.map((r) => r.id) } } });
      }
      return done(`Deleted ${targets.length} row${targets.length === 1 ? "" : "s"} from "${table.name}".`);
    }

    // update
    const values = parseValues(data.valuesText, state);
    if (values.length === 0) throw new Error(`Add at least one "column = value" line in the "${data.label}" block.`);
    for (const row of targets) {
      const next = { ...((row.data ?? {}) as Record<string, unknown>) };
      for (const v of values) next[v.column] = coerce(v.value, columnType(v.column));
      await prisma.dataTableRow.update({ where: { id: row.id }, data: { data: next as Prisma.InputJsonValue } });
    }
    return done(`Updated ${targets.length} row${targets.length === 1 ? "" : "s"} in "${table.name}".`);
  };
}
