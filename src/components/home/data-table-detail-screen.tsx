"use client";

import { ArrowLeftIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addDataTableRow, deleteDataTable, deleteDataTableRow, type DataTableDetail } from "@/lib/actions/data-tables";

/**
 * One data table: its columns and rows in a simple grid. Rows can be
 * added by hand (one input per column) and deleted; the table itself
 * can be deleted. Cell values are checked against the column types on
 * the server.
 */
export function DataTableDetailScreen({ table }: { table: DataTableDetail }) {
  const router = useRouter();
  const [rows, setRows] = useState(table.rows);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [confirmDeleteRowId, setConfirmDeleteRowId] = useState<string | null>(null);
  const [confirmDeleteTable, setConfirmDeleteTable] = useState(false);

  function cellText(value: unknown): string {
    if (value === null || value === undefined) return "—";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    return String(value);
  }

  async function onAddRow() {
    setAdding(true);
    const result = await addDataTableRow({ tableId: table.id, data: draft });
    setAdding(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const data: Record<string, unknown> = {};
    for (const col of table.columns) {
      const raw = draft[col.name] ?? "";
      data[col.name] = raw === "" ? null : col.type === "number" ? (Number.isNaN(Number(raw)) ? raw : Number(raw)) : col.type === "boolean" ? raw.trim().toLowerCase() === "true" || raw.trim().toLowerCase() === "yes" : raw;
    }
    setRows((list) => [...list, { id: result.data.id, data, createdAt: new Date().toISOString() }]);
    setDraft({});
    toast.success("Row added.");
  }

  async function onDeleteRow(rowId: string) {
    const result = await deleteDataTableRow({ tableId: table.id, rowId });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setRows((list) => list.filter((r) => r.id !== rowId));
    setConfirmDeleteRowId(null);
    toast.success("Row deleted.");
  }

  async function onDeleteTable() {
    const result = await deleteDataTable({ id: table.id });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`Data table “${table.name}” deleted.`);
    router.push("/dashboard/datatables");
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <Link href="/dashboard/datatables" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Data tables
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold tracking-tight">{table.name}</h2>
        <span className="text-sm text-muted-foreground">
          {table.columns.length} columns · {rows.length} rows · {table.projectName ?? "Personal"}
        </span>
        {confirmDeleteTable ? (
          <span className="ml-auto flex gap-1">
            <Button size="sm" variant="destructive" onClick={onDeleteTable}>
              Delete table
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteTable(false)}>
              Keep
            </Button>
          </span>
        ) : (
          <button
            type="button"
            className="ml-auto flex items-center gap-1 text-sm text-muted-foreground hover:text-destructive"
            onClick={() => setConfirmDeleteTable(true)}
          >
            <Trash2Icon className="size-4" /> Delete table
          </button>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Workflows can save their results here and read them back later.</p>

      {table.columns.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          This table has no columns yet, so rows cannot be added. Delete it and create a new one with columns.
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-left">
                {table.columns.map((col) => (
                  <th key={col.name} className="px-3 py-2 font-medium">
                    {col.name}
                    <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                      {col.type === "string" ? "Text" : col.type === "number" ? "Number" : col.type === "boolean" ? "Yes/No" : "Date"}
                    </span>
                  </th>
                ))}
                <th className="w-10" aria-label="Row actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b last:border-0">
                  {table.columns.map((col) => (
                    <td key={col.name} className="max-w-56 truncate px-3 py-2">
                      {cellText(row.data[col.name])}
                    </td>
                  ))}
                  <td className="px-2 py-2 text-right">
                    {confirmDeleteRowId === row.id ? (
                      <span className="flex justify-end gap-1">
                        <Button size="sm" variant="destructive" onClick={() => onDeleteRow(row.id)}>
                          Delete
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteRowId(null)}>
                          Keep
                        </Button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        aria-label="Delete row"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => setConfirmDeleteRowId(row.id)}
                      >
                        <Trash2Icon className="size-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={table.columns.length + 1} className="px-3 py-8 text-center text-muted-foreground">
                    No rows yet. Add the first row below.
                  </td>
                </tr>
              )}
              <tr className="bg-muted/30">
                {table.columns.map((col) => (
                  <td key={col.name} className="px-2 py-2">
                    <Input
                      value={draft[col.name] ?? ""}
                      onChange={(e) => setDraft((d) => ({ ...d, [col.name]: e.target.value }))}
                      placeholder={col.name}
                      className="h-8 bg-background"
                      aria-label={`New row: ${col.name}`}
                    />
                  </td>
                ))}
                <td className="px-2 py-2">
                  <Button size="sm" onClick={onAddRow} disabled={adding}>
                    <PlusIcon className="size-4" /> {adding ? "Adding…" : "Add"}
                  </Button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
