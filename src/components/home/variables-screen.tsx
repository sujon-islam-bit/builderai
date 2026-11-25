"use client";

import { PencilIcon, PlusIcon, Trash2Icon, VariableIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { createVariable, deleteVariable, updateVariable, type VariableSummary } from "@/lib/actions/variables";
import { cn } from "@/lib/utils";

/**
 * The Variables tab of the Overview, mirroring n8n's: an empty state with
 * a "Create your first variable" call, otherwise the list of variables
 * with their scope, an inline value editor and delete. The create dialog
 * matches n8n's New variable dialog (Key, Value, Scope).
 */
export function VariablesScreen({
  variables,
  projects,
  autoOpen = false,
  fixedProject,
}: {
  variables: VariableSummary[];
  projects: { id: string; name: string }[];
  autoOpen?: boolean;
  /** Inside a project page: new variables always belong to that project. */
  fixedProject?: { id: string; name: string };
}) {
  const router = useRouter();
  const [rows, setRows] = useState(variables);
  const [createOpen, setCreateOpen] = useState(autoOpen);
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [scope, setScope] = useState("personal");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (autoOpen) setCreateOpen(true);
  }, [autoOpen]);

  function scopeLabel(row: VariableSummary): string {
    if (row.scope === "global") return "Global";
    if (row.scope === "project") return row.projectName ?? "Project";
    return "Personal";
  }

  async function onCreate() {
    setSaving(true);
    const result = await createVariable({
      key: key.trim(),
      value,
      scope: fixedProject ? "project" : scope === "global" || scope === "personal" ? scope : "project",
      projectId: fixedProject ? fixedProject.id : scope === "global" || scope === "personal" ? null : scope,
    });
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`Variable “${key.trim()}” created.`);
    setCreateOpen(false);
    setKey("");
    setValue("");
    setScope("personal");
    router.refresh();
  }

  async function onSaveValue(row: VariableSummary) {
    const result = await updateVariable({ id: row.id, value: editValue });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setRows((list) => list.map((r) => (r.id === row.id ? { ...r, value: editValue } : r)));
    setEditingId(null);
    toast.success("Variable updated.");
  }

  async function onDelete(row: VariableSummary) {
    const result = await deleteVariable({ id: row.id });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setRows((list) => list.filter((r) => r.id !== row.id));
    setConfirmDeleteId(null);
    toast.success(`Variable “${row.key}” deleted.`);
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">A variable stores one value under a name, so every workflow can use the same value.</p>
        {rows.length > 0 && (
          <Button onClick={() => setCreateOpen(true)}>
            <PlusIcon className="size-4" /> Create variable
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed p-10 text-center">
          <VariableIcon className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-medium">Create your first variable</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Store values you can reference across all your workflows — for example your support email or your company name, written once and used
            everywhere.
          </p>
          <Button className="mt-4 bg-foreground text-background hover:bg-foreground/90" onClick={() => setCreateOpen(true)}>
            Create variable
          </Button>
        </div>
      ) : (
        <div className="mt-4 grid gap-2">
          {rows.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3">
              <code className="text-sm font-semibold">{row.key}</code>
              {editingId === row.id ? (
                <>
                  <Input value={editValue} onChange={(e) => setEditValue(e.target.value)} className="h-8 max-w-sm flex-1" autoFocus />
                  <Button size="sm" onClick={() => onSaveValue(row)}>
                    Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{row.value || "—"}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">{scopeLabel(row)}</span>
                  <button
                    type="button"
                    aria-label={`Edit ${row.key}`}
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setEditingId(row.id);
                      setEditValue(row.value);
                    }}
                  >
                    <PencilIcon className="size-4" />
                  </button>
                  {confirmDeleteId === row.id ? (
                    <>
                      <Button size="sm" variant="destructive" onClick={() => onDelete(row)}>
                        Delete
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>
                        Keep
                      </Button>
                    </>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Delete ${row.key}`}
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => setConfirmDeleteId(row.id)}
                    >
                      <Trash2Icon className="size-4" />
                    </button>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New variable</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Give it a short name and a value. Workflows can then use this value by its name.</p>
          <div className="grid gap-3">
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">
                Key <span className="text-destructive">*</span>
              </span>
              <Input value={key} onChange={(e) => setKey(e.target.value)} placeholder="Enter a name" />
              {key.trim() === "" && <span className="text-xs text-destructive">This field is required</span>}
            </label>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Value</span>
              <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Enter a value" />
            </label>
            {fixedProject ? (
              <p className="text-sm text-muted-foreground">
                Saved in <span className="font-medium text-foreground">{fixedProject.name}</span> — workflows in
                this project can use it.
              </p>
            ) : (
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Scope</span>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                aria-label="Variable scope"
              >
                <option value="global">Global</option>
                <option value="personal">Personal</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <span className="text-xs text-muted-foreground">Global works in every space. Personal and project scopes work only in that space.</span>
            </label>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={onCreate} disabled={saving || key.trim() === ""} className={cn(saving && "opacity-70")}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
