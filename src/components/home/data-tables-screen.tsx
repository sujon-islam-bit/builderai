"use client";

import { PlusIcon, TableIcon, Trash2Icon, XIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  createDataTable,
  deleteDataTable,
  type DataTableColumn,
  type DataTableColumnType,
  type DataTableSummary,
} from "@/lib/actions/data-tables";

/**
 * The Data tables tab of the Overview, mirroring n8n's: an empty state
 * with "Create your first data table", otherwise the list of tables.
 * Creating matches n8n's dialog: a name, then either "From scratch"
 * (define the columns yourself) or "Import CSV" (the first CSV row
 * becomes the columns and every other row is imported).
 */
export function DataTablesScreen({
  tables,
  projects,
  autoOpen = false,
  fixedProjectId,
}: {
  tables: DataTableSummary[];
  projects: { id: string; name: string }[];
  autoOpen?: boolean;
  /** Inside a project page: new tables always belong to that project. */
  fixedProjectId?: string;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(tables);
  const [createOpen, setCreateOpen] = useState(autoOpen);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"scratch" | "csv">("scratch");
  const [columns, setColumns] = useState<DataTableColumn[]>([{ name: "", type: "string" }]);
  const [csvText, setCsvText] = useState("");
  const [projectId, setProjectId] = useState<string>(fixedProjectId ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoOpen) setCreateOpen(true);
  }, [autoOpen]);

  async function onCreate() {
    setSaving(true);
    const cleanColumns = columns.filter((c) => c.name.trim() !== "");
    const result = await createDataTable({
      name: name.trim(),
      columns: mode === "scratch" ? cleanColumns : [],
      csvText: mode === "csv" ? csvText : undefined,
      projectId: projectId === "" ? null : projectId,
    });
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`Data table “${name.trim()}” created.`);
    setCreateOpen(false);
    router.push(`/dashboard/datatables/${result.data.id}`);
  }

  async function onDelete(row: DataTableSummary) {
    const result = await deleteDataTable({ id: row.id });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setRows((list) => list.filter((r) => r.id !== row.id));
    setConfirmDeleteId(null);
    toast.success(`Data table “${row.name}” deleted.`);
  }

  const createDisabled = saving || name.trim() === "" || (mode === "csv" && csvText.trim() === "");

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">A data table is a simple spreadsheet your workflows can read and write.</p>
        {rows.length > 0 && (
          <Button onClick={() => setCreateOpen(true)}>
            <PlusIcon className="size-4" /> Create data table
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed p-10 text-center">
          <TableIcon className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-medium">Create your first data table</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Use data tables to persist execution results, share data between workflows, and track metrics for evaluation.
          </p>
          <Button className="mt-4 bg-foreground text-background hover:bg-foreground/90" onClick={() => setCreateOpen(true)}>
            Create data table
          </Button>
        </div>
      ) : (
        <div className="mt-4 grid gap-2">
          {rows.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3">
              <Link href={`/dashboard/datatables/${row.id}`} className="font-medium hover:underline">
                {row.name}
              </Link>
              <span className="text-sm text-muted-foreground">
                {row.columns.length} columns · {row.rowCount} rows
              </span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">{row.projectName ?? "Personal"}</span>
              {confirmDeleteId === row.id ? (
                <span className="ml-auto flex gap-1">
                  <Button size="sm" variant="destructive" onClick={() => onDelete(row)}>
                    Delete
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>
                    Keep
                  </Button>
                </span>
              ) : (
                <button
                  type="button"
                  aria-label={`Delete ${row.name}`}
                  className="ml-auto text-muted-foreground hover:text-destructive"
                  onClick={() => setConfirmDeleteId(row.id)}
                >
                  <Trash2Icon className="size-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create new data table</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Name the table, then either set up its columns yourself or bring them in from a CSV file.</p>
          <div className="grid gap-3">
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">
                Data table name <span className="text-destructive">*</span>
              </span>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter data table name" />
            </label>
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="radio" name="dt-mode" checked={mode === "scratch"} onChange={() => setMode("scratch")} />
                From scratch
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="dt-mode" checked={mode === "csv"} onChange={() => setMode("csv")} />
                Import CSV
              </label>
            </div>

            {mode === "scratch" ? (
              <div className="grid gap-2">
                <span className="text-sm font-medium">Columns</span>
                {columns.map((col, i) => (
                  <div key={i} className="flex gap-2">
                    <Input
                      value={col.name}
                      onChange={(e) => setColumns((list) => list.map((c, j) => (j === i ? { ...c, name: e.target.value } : c)))}
                      placeholder={i === 0 ? "e.g. name" : "Column name"}
                      className="flex-1"
                    />
                    <select
                      value={col.type}
                      onChange={(e) =>
                        setColumns((list) => list.map((c, j) => (j === i ? { ...c, type: e.target.value as DataTableColumnType } : c)))
                      }
                      className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                      aria-label="Column type"
                    >
                      <option value="string">Text</option>
                      <option value="number">Number</option>
                      <option value="boolean">Yes/No</option>
                      <option value="date">Date</option>
                    </select>
                    <button
                      type="button"
                      aria-label="Remove column"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => setColumns((list) => list.filter((_, j) => j !== i))}
                    >
                      <XIcon className="size-4" />
                    </button>
                  </div>
                ))}
                <Button variant="outline" size="sm" className="w-fit" onClick={() => setColumns((list) => [...list, { name: "", type: "string" }])}>
                  <PlusIcon className="size-4" /> Add column
                </Button>
              </div>
            ) : (
              <div className="grid gap-2">
                <span className="text-sm font-medium">CSV data</span>
                <Textarea
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={"name,city,cost\nRahim,Dhaka,120\nSelim,Khulna,60"}
                  rows={6}
                  className="font-mono text-xs"
                />
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                    Choose a .csv file
                  </Button>
                  <span className="text-xs text-muted-foreground">The first row becomes the column names. Up to 1,000 rows.</span>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) setCsvText(await file.text());
                    }}
                  />
                </div>
              </div>
            )}

            {!fixedProjectId && (
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Space</span>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                aria-label="Data table space"
              >
                <option value="">Personal</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={onCreate} disabled={createDisabled}>
              {saving ? "Creating…" : "Create"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
