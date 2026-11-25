"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "./agents";

/**
 * Data tables (n8n-style): user tables with named, typed columns and rows.
 * Used to persist run results, share data between workflows and track
 * metrics. Columns are stored as JSON: [{ name, type }].
 */

export type DataTableColumnType = "string" | "number" | "boolean" | "date";

export interface DataTableColumn {
  name: string;
  type: DataTableColumnType;
}

export interface DataTableSummary {
  id: string;
  name: string;
  columns: DataTableColumn[];
  rowCount: number;
  projectId: string | null;
  projectName: string | null;
  updatedAt: string;
}

export interface DataTableDetail extends DataTableSummary {
  rows: { id: string; data: Record<string, unknown>; createdAt: string }[];
}

const columnSchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(["string", "number", "boolean", "date"]),
});

function readColumns(raw: unknown): DataTableColumn[] {
  if (!Array.isArray(raw)) return [];
  const out: DataTableColumn[] = [];
  for (const item of raw) {
    const parsed = columnSchema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

function toSummary(row: {
  id: string;
  name: string;
  columns: unknown;
  projectId: string | null;
  updatedAt: Date;
  project: { name: string } | null;
  _count: { rows: number };
}): DataTableSummary {
  return {
    id: row.id,
    name: row.name,
    columns: readColumns(row.columns),
    rowCount: row._count.rows,
    projectId: row.projectId,
    projectName: row.project?.name ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** All of the signed-in user's data tables, newest first. */
export async function listDataTables(): Promise<DataTableSummary[]> {
  const user = await requireUser();
  const rows = await prisma.dataTable.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    include: { project: { select: { name: true } }, _count: { select: { rows: true } } },
  });
  return rows.map(toSummary);
}

/** Quote-aware CSV parser: first row is the header. (Not exported — a
 * "use server" file may only export async actions.) */
function parseCsv(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const clean = text.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      record.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      record.push(field);
      field = "";
      if (record.some((cell) => cell.trim() !== "")) records.push(record);
      record = [];
    } else field += ch;
  }
  record.push(field);
  if (record.some((cell) => cell.trim() !== "")) records.push(record);
  if (records.length === 0) return { headers: [], rows: [] };
  const headers = records[0].map((h, i) => h.trim() || `column${i + 1}`);
  const rows = records.slice(1).map((cells) => {
    const out: Record<string, string> = {};
    headers.forEach((h, i) => {
      out[h] = cells[i] ?? "";
    });
    return out;
  });
  return { headers, rows };
}

function guessType(values: string[]): DataTableColumnType {
  const filled = values.filter((v) => v.trim() !== "");
  if (filled.length === 0) return "string";
  if (filled.every((v) => v.trim().toLowerCase() === "true" || v.trim().toLowerCase() === "false")) return "boolean";
  if (filled.every((v) => !Number.isNaN(Number(v)))) return "number";
  if (filled.every((v) => !Number.isNaN(Date.parse(v)))) return "date";
  return "string";
}

function coerce(value: string, type: DataTableColumnType): unknown {
  if (value === "") return null;
  if (type === "number") {
    const n = Number(value);
    return Number.isNaN(n) ? value : n;
  }
  if (type === "boolean") return value.trim().toLowerCase() === "true";
  return value;
}

const createSchema = z.object({
  name: z.string().trim().min(1, "Give the data table a name.").max(120),
  columns: z.array(columnSchema).max(50).default([]),
  csvText: z.string().max(2_000_000).optional(),
  projectId: z.string().nullable().optional(),
});

/** Create a data table from scratch (columns) or by importing CSV text. */
export async function createDataTable(input: z.input<typeof createSchema>): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the table details." };

  let projectId: string | null = null;
  if (parsed.data.projectId) {
    const project = await prisma.project.findFirst({ where: { id: parsed.data.projectId, userId: user.id }, select: { id: true } });
    if (!project) return { ok: false, error: "That project could not be found." };
    projectId = project.id;
  }

  let columns: DataTableColumn[] = parsed.data.columns;
  let seedRows: Record<string, unknown>[] = [];
  if (parsed.data.csvText && parsed.data.csvText.trim() !== "") {
    const { headers, rows } = parseCsv(parsed.data.csvText);
    if (headers.length === 0) return { ok: false, error: "That CSV file looks empty." };
    if (rows.length > 1000) return { ok: false, error: "CSV import is limited to 1,000 rows at a time." };
    columns = headers.map((h) => ({ name: h, type: guessType(rows.map((r) => r[h] ?? "")) }));
    seedRows = rows.map((r) => {
      const out: Record<string, unknown> = {};
      for (const col of columns) out[col.name] = coerce(r[col.name] ?? "", col.type);
      return out;
    });
  }
  const names = columns.map((c) => c.name);
  if (new Set(names).size !== names.length) return { ok: false, error: "Column names must be different from each other." };

  const table = await prisma.dataTable.create({
    data: { userId: user.id, name: parsed.data.name, columns: columns as unknown as Prisma.InputJsonValue, projectId },
  });
  if (seedRows.length > 0) {
    await prisma.dataTableRow.createMany({
      data: seedRows.map((data) => ({ tableId: table.id, data: data as Prisma.InputJsonValue })),
    });
  }
  revalidatePath("/dashboard/datatables");
  return { ok: true, data: { id: table.id } };
}

/** One table with its rows (newest 200). */
export async function getDataTable(id: string): Promise<DataTableDetail | null> {
  const user = await requireUser();
  const row = await prisma.dataTable.findFirst({
    where: { id, userId: user.id },
    include: {
      project: { select: { name: true } },
      _count: { select: { rows: true } },
      rows: { orderBy: { createdAt: "asc" }, take: 200 },
    },
  });
  if (!row) return null;
  return {
    ...toSummary(row),
    rows: row.rows.map((r) => ({
      id: r.id,
      data: (r.data ?? {}) as Record<string, unknown>,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function addDataTableRow(input: { tableId: string; data: Record<string, string> }): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const table = await prisma.dataTable.findFirst({ where: { id: input.tableId, userId: user.id }, select: { id: true, columns: true } });
  if (!table) return { ok: false, error: "That data table could not be found." };
  const columns = readColumns(table.columns);
  const data: Record<string, unknown> = {};
  for (const col of columns) data[col.name] = coerce(input.data[col.name] ?? "", col.type);
  const row = await prisma.dataTableRow.create({ data: { tableId: table.id, data: data as Prisma.InputJsonValue } });
  await prisma.dataTable.update({ where: { id: table.id }, data: { updatedAt: new Date() } });
  revalidatePath(`/dashboard/datatables/${table.id}`);
  return { ok: true, data: { id: row.id } };
}

export async function deleteDataTableRow(input: { tableId: string; rowId: string }): Promise<ActionResult> {
  const user = await requireUser();
  const table = await prisma.dataTable.findFirst({ where: { id: input.tableId, userId: user.id }, select: { id: true } });
  if (!table) return { ok: false, error: "That data table could not be found." };
  await prisma.dataTableRow.deleteMany({ where: { id: input.rowId, tableId: table.id } });
  revalidatePath(`/dashboard/datatables/${table.id}`);
  return { ok: true, data: undefined };
}

export async function deleteDataTable(input: { id: string }): Promise<ActionResult> {
  const user = await requireUser();
  const result = await prisma.dataTable.deleteMany({ where: { id: input.id, userId: user.id } });
  if (result.count === 0) return { ok: false, error: "That data table could not be found." };
  revalidatePath("/dashboard/datatables");
  return { ok: true, data: undefined };
}
