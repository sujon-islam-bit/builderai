"use client";

import { CheckCircle2Icon, FunnelIcon, InfoIcon, MoreHorizontalIcon, Trash2Icon, XCircleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { deleteRun } from "@/lib/actions/runs";
import type { RunListItem } from "@/lib/runs/queries";
import { cn } from "@/lib/utils";
import { formatExecDate, statusWord } from "./exec-format";
import { formatDuration } from "@/lib/format";

export interface ExecFilters {
  agent?: string;
  status?: string;
  from?: string;
  to?: string;
}

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "Any Status" },
  { value: "error", label: "Error" },
  { value: "stopped", label: "Canceled" },
  { value: "running", label: "Running" },
  { value: "success", label: "Success" },
  { value: "waiting", label: "Waiting" },
];

function hrefFor(filters: ExecFilters, page?: number): string {
  const params = new URLSearchParams();
  if (filters.agent) params.set("wf", filters.agent);
  if (filters.status) params.set("status", filters.status);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (page && page > 1) params.set("page", String(page));
  const text = params.toString();
  return text ? `/executions?${text}` : "/executions";
}

/**
 * The global Executions view, structured like n8n's: "No active executions" +
 * a Filters popover over a full-width table (Workflow | Status | Started |
 * Run Time | Exec. ID), error rows tinted, a Delete row menu, and the
 * "No more executions to fetch" footer.
 */
export function ExecutionsTable({
  runs,
  agents,
  filters,
  page,
  pages,
}: {
  runs: RunListItem[];
  agents: { id: string; name: string }[];
  filters: ExecFilters;
  page: number;
  pages: number;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);

  function applyFilters(next: ExecFilters) {
    router.push(hrefFor(next));
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function deleteOne(id: string) {
    const result = await deleteRun(id);
    if (result.ok) {
      toast.success("Execution deleted");
      router.refresh();
    } else {
      toast.error("Could not delete", { description: result.error });
    }
  }

  async function deleteSelected() {
    setDeleting(true);
    let failed = 0;
    for (const id of selected) {
      const result = await deleteRun(id);
      if (!result.ok) failed++;
    }
    setDeleting(false);
    setSelected(new Set());
    if (failed === 0) toast.success("Executions deleted");
    else toast.error(`${failed} execution(s) could not be deleted`);
    router.refresh();
  }

  function openRun(run: RunListItem) {
    if (run.agentId) router.push(`/executions?agent=${run.agentId}&run=${run.id}`);
    else router.push(`/executions/${run.id}`);
  }

  const selectClass =
    "h-9 w-full rounded-lg border bg-background px-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30";

  return (
    <div>
      <div className="flex items-center gap-2">
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          No active executions <InfoIcon className="size-4" />
        </p>
        {selected.size > 0 && (
          <Button size="sm" variant="destructive" className="ml-2" onClick={deleteSelected} disabled={deleting}>
            <Trash2Icon /> Delete selected ({selected.size})
          </Button>
        )}
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Filters"
              className="ml-auto flex size-9 items-center justify-center rounded-full border bg-background hover:bg-muted"
            >
              <FunnelIcon className="size-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-[420px] max-w-[92vw]">
            <div className="grid gap-4">
              <div className="grid gap-1.5">
                <label className="text-[13px] font-medium">Workflows</label>
                <select
                  className={selectClass}
                  value={filters.agent ?? ""}
                  onChange={(e) => applyFilters({ ...filters, agent: e.target.value || undefined })}
                >
                  <option value="">All Workflows</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <label className="text-[13px] font-medium">Status</label>
                <select
                  className={selectClass}
                  value={filters.status ?? ""}
                  onChange={(e) => applyFilters({ ...filters, status: e.target.value || undefined })}
                >
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.label} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <label className="text-[13px] font-medium">Execution start</label>
                <span className="text-xs text-muted-foreground">Earliest to Latest</span>
                <input
                  type="datetime-local"
                  className={selectClass}
                  value={filters.from ?? ""}
                  onChange={(e) => applyFilters({ ...filters, from: e.target.value || undefined })}
                />
                <span className="text-xs text-muted-foreground">To</span>
                <input
                  type="datetime-local"
                  className={selectClass}
                  value={filters.to ?? ""}
                  onChange={(e) => applyFilters({ ...filters, to: e.target.value || undefined })}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Execution tags, ratings and highlighted data arrive with their clone phases.
              </p>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <div className="mt-3 overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b text-left text-[13px] text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-2.5">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  checked={runs.length > 0 && runs.every((r) => selected.has(r.id))}
                  onChange={(e) => setSelected(e.target.checked ? new Set(runs.map((r) => r.id)) : new Set())}
                />
              </th>
              <th className="px-3 py-2.5 font-medium">Workflow</th>
              <th className="px-3 py-2.5 font-medium">Status</th>
              <th className="px-3 py-2.5 font-medium">Started</th>
              <th className="px-3 py-2.5 font-medium">Run Time</th>
              <th className="px-3 py-2.5 font-medium">Exec. ID</th>
              <th className="w-10 px-3 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {runs.map((run) => {
              const isError = run.status === "error" || run.status === "interrupted";
              return (
                <tr
                  key={run.id}
                  onClick={() => openRun(run)}
                  className={cn("cursor-pointer hover:bg-muted/40", isError && "bg-red-50 hover:bg-red-100/60 dark:bg-red-950/20 dark:hover:bg-red-950/30")}
                >
                  <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" aria-label="Select execution" checked={selected.has(run.id)} onChange={() => toggle(run.id)} />
                  </td>
                  <td className="max-w-56 truncate px-3 py-3 font-medium">{run.agentName}</td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      {run.status === "success" ? (
                        <CheckCircle2Icon className="size-4 text-emerald-500" />
                      ) : isError ? (
                        <XCircleIcon className="size-4 text-red-500" />
                      ) : (
                        <span className="size-2 rounded-full bg-muted-foreground/50" />
                      )}
                      {statusWord(run.status)}
                    </span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{formatExecDate(run.startedAt)}</td>
                  <td className="px-3 py-3 whitespace-nowrap tabular-nums">{run.durationMs === null ? "—" : formatDuration(run.durationMs)}</td>
                  <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{run.id.slice(0, 8)}</td>
                  <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" aria-label="Execution actions" className="rounded-md p-1 hover:bg-muted">
                          <MoreHorizontalIcon className="size-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => void deleteOne(run.id)}>Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              );
            })}
            {runs.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-14 text-center text-muted-foreground">
                  No executions match. Runs appear here the moment a workflow runs.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-center gap-4 text-[13px] text-muted-foreground">
        {pages > 1 && (
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => router.push(hrefFor(filters, page - 1))}>
            Previous
          </Button>
        )}
        <span>{pages > 1 ? `Page ${page} of ${pages} · ` : ""}No more executions to fetch</span>
        {pages > 1 && (
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => router.push(hrefFor(filters, page + 1))}>
            Next
          </Button>
        )}
      </div>
    </div>
  );
}
