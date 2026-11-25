"use client";

import "@xyflow/react/dist/style.css";

import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useReactFlow } from "@xyflow/react";
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ExternalLinkIcon,
  FunnelIcon,
  InfoIcon,
  RotateCcwIcon,
  Trash2Icon,
  XCircleIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BuilderContext, type NodeRunStatus } from "@/components/builder/builder-context";
import { graphToFlow } from "@/components/builder/flow-types";
import { nodeTypes } from "@/components/builder/nodes/flow-nodes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { deleteRun, retryRun } from "@/lib/actions/runs";
import type { AgentGraph } from "@/lib/agents/schema";
import { formatDuration, formatTokens } from "@/lib/format";
import type { RunDetail, RunListItem } from "@/lib/runs/queries";
import type { RunStep } from "@/lib/runs/steps";
import { cn } from "@/lib/utils";
import { formatExecDate, statusLine } from "./exec-format";

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "Any Status" },
  { value: "error", label: "Error" },
  { value: "stopped", label: "Canceled" },
  { value: "running", label: "Running" },
  { value: "success", label: "Success" },
  { value: "waiting", label: "Waiting" },
];

/** Refit once the canvas has its real size (the init fit can race layout). */
function FitOnMount() {
  const rf = useReactFlow();
  useEffect(() => {
    const timer = setTimeout(() => void rf.fitView({ padding: 0.12, maxZoom: 1 }), 150);
    return () => clearTimeout(timer);
  }, [rf]);
  return null;
}

function ExecutionCanvas({ graph, steps }: { graph: AgentGraph; steps: RunStep[] }) {
  const flow = useMemo(() => graphToFlow(graph), [graph]);
  const nodeStatus = useMemo(() => {
    const map: Record<string, NodeRunStatus> = {};
    for (const step of steps) {
      map[step.nodeId] = step.status === "error" ? "error" : step.status === "running" ? "running" : "done";
    }
    return map;
  }, [steps]);
  return (
    <BuilderContext value={{ nodeStatus, issuesByNode: {} }}>
      <ReactFlowProvider>
        <ReactFlow
          nodes={flow.nodes}
          edges={flow.edges}
          nodeTypes={nodeTypes}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          panOnDrag
          zoomOnScroll
          minZoom={0.15}
          fitView
          fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={28} size={1.1} />
          <FitOnMount />
        </ReactFlow>
      </ReactFlowProvider>
    </BuilderContext>
  );
}

/**
 * One workflow's Executions view, structured like n8n's: a 300px list
 * (Auto refresh + Filters, two-line rows, saving note) beside the detail
 * pane — header with Copy/Debug/Retry/Delete, a read-only canvas showing
 * how the run went, an error card, and the Logs strip with per-step output.
 */
export function ExecutionsExplorer({
  agent,
  graph,
  runs,
  selected,
}: {
  agent: { id: string; name: string };
  graph: AgentGraph | null;
  runs: RunListItem[];
  selected: RunDetail | null;
}) {
  const router = useRouter();
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [logsOpen, setLogsOpen] = useState(false);
  const [stepId, setStepId] = useState<string | null>(null);
  const [errorCardOpen, setErrorCardOpen] = useState(true);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [savingOpen, setSavingOpen] = useState(false);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => router.refresh(), 15_000);
    return () => clearInterval(timer);
  }, [autoRefresh, router]);

  useEffect(() => {
    setErrorCardOpen(true);
    setDeleteArmed(false);
    setStepId(null);
  }, [selected?.id]);

  const visibleRuns = useMemo(
    () => runs.filter((r) => !statusFilter || r.status === statusFilter || (statusFilter === "error" && r.status === "interrupted")),
    [runs, statusFilter],
  );

  const activeStep = useMemo(() => {
    if (!selected) return null;
    return selected.steps.find((s) => s.nodeId === stepId) ?? selected.steps.find((s) => s.status === "error") ?? selected.steps[0] ?? null;
  }, [selected, stepId]);

  async function retry(run: RunListItem | RunDetail) {
    const result = await retryRun(run.id);
    if (result.ok) {
      toast.success("Retry started", { description: "Running the workflow again with its current version." });
      if (result.newRunId) router.push(`/executions?agent=${agent.id}&run=${result.newRunId}`);
      router.refresh();
    } else {
      toast.error("Could not retry", { description: result.error });
    }
  }

  async function remove() {
    if (!selected) return;
    if (!deleteArmed) {
      setDeleteArmed(true);
      return;
    }
    const result = await deleteRun(selected.id);
    if (result.ok) {
      toast.success("Execution deleted");
      router.push(`/executions?agent=${agent.id}`);
      router.refresh();
    } else {
      toast.error("Could not delete", { description: result.error });
    }
  }

  const selectedLine = selected ? statusLine(selected.status, selected.durationMs) : null;
  const errorStep = selected?.steps.find((s) => s.status === "error");

  return (
    <div className="flex min-h-0 flex-1">
      {/* ── List column (full-width on phones until a run is picked) ── */}
      <aside
        className={cn(
          "flex-col border-r bg-background",
          selected ? "hidden md:flex md:w-[300px] md:shrink-0" : "flex w-full md:w-[300px] md:shrink-0",
        )}
      >
        <div className="p-4 pb-2">
          <h2 className="text-xl font-semibold">Executions</h2>
          <p className="mt-1 flex items-center gap-1.5 text-[13px] text-muted-foreground">
            No active executions <InfoIcon className="size-3.5" />
          </p>
          <div className="mt-3 flex items-center gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} className="size-4 accent-neutral-900 dark:accent-white" />
              Auto refresh
            </label>
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" aria-label="Filters" className="ml-auto flex size-8 items-center justify-center rounded-full border hover:bg-muted">
                  <FunnelIcon className="size-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72">
                <div className="grid gap-1.5">
                  <label className="text-[13px] font-medium">Status</label>
                  <select
                    className="h-9 w-full rounded-lg border bg-background px-2 text-sm outline-none focus:border-brand"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    {STATUS_OPTIONS.map((o) => (
                      <option key={o.label} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-2 text-xs text-muted-foreground">Tags, ratings and highlighted data arrive with their clone phases.</p>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {visibleRuns.map((run) => {
            const line = statusLine(run.status, run.durationMs);
            const isError = line.tone === "error";
            return (
              <div
                key={run.id}
                onClick={() => router.push(`/executions?agent=${agent.id}&run=${run.id}`)}
                className={cn(
                  "relative flex cursor-pointer items-center gap-1 border-l-[3px] px-4 py-2.5 hover:bg-muted/50",
                  isError ? "border-l-red-500" : line.tone === "success" ? "border-l-emerald-500" : "border-l-transparent",
                  selected?.id === run.id && "bg-muted",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">{formatExecDate(run.startedAt)}</span>
                  <span className={cn("block text-[13px]", isError ? "text-red-600 dark:text-red-400" : line.tone === "success" ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                    {line.text}
                  </span>
                </span>
                {isError && (
                  <span onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" aria-label="Execution actions" className="rounded-full border p-1.5 hover:bg-muted">
                          <RotateCcwIcon className="size-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-64">
                        <DropdownMenuItem onClick={() => void retry(run)} disabled={run.trigger !== "workflow"}>
                          <span>
                            <span className="block font-medium">Retry with current version</span>
                            <span className="block text-xs text-muted-foreground">
                              {run.trigger === "workflow" ? "Includes the latest changes" : "Only workflow runs can be retried"}
                            </span>
                          </span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </span>
                )}
              </div>
            );
          })}
          {visibleRuns.length === 0 && <p className="px-4 py-8 text-sm text-muted-foreground">No executions found for this workflow.</p>}
        </div>
        <div className="border-t">
          <button type="button" onClick={() => setSavingOpen((o) => !o)} className="flex w-full items-center gap-1 px-4 py-3 text-left text-[13px] text-muted-foreground hover:text-foreground">
            Which executions is this workflow saving?
            {savingOpen ? <ChevronUpIcon className="size-4" /> : <ChevronDownIcon className="size-4" />}
          </button>
          {savingOpen && (
            <div className="grid gap-1.5 px-4 pb-4 text-[13px]">
              <p className="flex items-center gap-1.5">
                <CheckIcon className="size-4 text-emerald-500" /> Production executions
              </p>
              <p className="flex items-center gap-1.5">
                <CheckIcon className="size-4 text-emerald-500" /> Test executions
              </p>
              <Link href={`/agents/${agent.id}`} className="text-muted-foreground underline underline-offset-2 hover:text-foreground">
                You can change this in Workflow settings
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* ── Detail pane ── */}
      <section className={cn("min-w-0 flex-1 flex-col", selected ? "flex" : "hidden md:flex")}>
        {!selected ? (
          <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-muted-foreground">
            {runs.length === 0 ? "No executions found for this workflow." : "Pick an execution from the list to see how it ran."}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start gap-3 border-b px-4 py-3">
              <Link
                href={`/executions?agent=${agent.id}`}
                className="-ml-1 rounded-md p-1.5 hover:bg-muted md:hidden"
                aria-label="Back to executions list"
              >
                <ArrowLeftIcon className="size-5" />
              </Link>
              <div className="min-w-0">
                <h3 className="text-2xl font-semibold">{formatExecDate(selected.startedAt)}</h3>
                <p className={cn("mt-1 text-sm", selectedLine?.tone === "error" ? "text-red-600 dark:text-red-400" : selectedLine?.tone === "success" ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                  {selectedLine?.text} | ID#{selected.id.slice(0, 8)}
                </p>
              </div>
              <div className="ml-auto flex items-center gap-2">
                {selected.status === "success" ? (
                  <Button variant="outline" size="sm" className="rounded-full" asChild>
                    <Link href={`/agents/${agent.id}`}>Copy to editor</Link>
                  </Button>
                ) : selectedLine?.tone === "error" ? (
                  <>
                    <Button variant="outline" size="sm" className="rounded-full" asChild>
                      <Link href={`/agents/${agent.id}`}>Debug in editor</Link>
                    </Button>
                    <button
                      type="button"
                      aria-label="Retry execution"
                      title="Retry execution"
                      onClick={() => void retry(selected)}
                      disabled={selected.trigger !== "workflow"}
                      className="flex size-8 items-center justify-center rounded-full border hover:bg-muted disabled:opacity-40"
                    >
                      <RotateCcwIcon className="size-4" />
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  aria-label="Delete this execution"
                  title={deleteArmed ? "Click again to confirm" : "Delete this execution"}
                  onClick={() => void remove()}
                  className={cn("flex h-8 items-center gap-1 rounded-lg border px-2 hover:bg-muted", deleteArmed && "border-destructive text-destructive")}
                >
                  <Trash2Icon className="size-4" />
                  {deleteArmed && <span className="text-xs font-medium">Confirm?</span>}
                </button>
              </div>
            </div>

            <div className="relative min-h-0 flex-1 bg-[#f5f5f5] dark:bg-[#121212]">
              {graph ? (
                <ExecutionCanvas graph={graph} steps={selected.steps} />
              ) : (
                <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
                  The workflow was deleted, so its canvas is gone — the step record below still shows how the run went.
                </div>
              )}
              {selected.status === "error" && errorCardOpen && (
                <div className="absolute right-4 bottom-4 w-80 max-w-[calc(100%-2rem)] rounded-xl border bg-card p-4 shadow-lg">
                  <div className="flex items-start gap-2">
                    <XCircleIcon className="mt-0.5 size-5 shrink-0 text-red-500" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">Problem in node &lsquo;{errorStep?.label ?? "—"}&rsquo;</p>
                      <p className="mt-1 line-clamp-4 text-[13px] text-muted-foreground">{selected.error ?? errorStep?.output ?? "The run failed."}</p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-3 rounded-full"
                        onClick={() => (agent.id ? router.push(`/agents/${agent.id}`) : undefined)}
                      >
                        Open in editor
                      </Button>
                    </div>
                    <button type="button" aria-label="Dismiss" onClick={() => setErrorCardOpen(false)} className="rounded p-0.5 hover:bg-muted">
                      <XIcon className="size-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Logs strip */}
            <div className="border-t bg-background">
              <div className="flex h-9 items-center px-3 text-[13px]">
                <span className="font-medium">Logs</span>
                <span className="ml-auto flex items-center gap-1">
                  <a href={`/executions/${selected.id}`} target="_blank" rel="noreferrer" aria-label="Pop out panel" className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <ExternalLinkIcon className="size-4" />
                  </a>
                  <button type="button" aria-label={logsOpen ? "Collapse panel" : "Open panel"} onClick={() => setLogsOpen((o) => !o)} className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                    {logsOpen ? <ChevronDownIcon className="size-4" /> : <ChevronUpIcon className="size-4" />}
                  </button>
                </span>
              </div>
              {logsOpen && (
                <div className="flex h-[270px] border-t">
                  <div className="w-[40%] shrink-0 overflow-y-auto border-r p-3">
                    <p className="text-[13px] text-muted-foreground">
                      {selectedLine?.text} | {formatTokens(selected.inputTokens + selected.outputTokens)} Tokens
                    </p>
                    <div className="mt-2 grid gap-0.5">
                      {selected.steps.map((step) => (
                        <button
                          key={step.nodeId}
                          type="button"
                          onClick={() => setStepId(step.nodeId)}
                          className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted", activeStep?.nodeId === step.nodeId && "bg-muted")}
                        >
                          {step.status === "error" ? (
                            <XCircleIcon className="size-4 shrink-0 text-red-500" />
                          ) : (
                            <CheckIcon className="size-4 shrink-0 text-emerald-500" />
                          )}
                          <span className="min-w-0 flex-1 truncate">{step.label}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">{step.durationMs === null ? "" : formatDuration(step.durationMs)}</span>
                        </button>
                      ))}
                      {selected.steps.length === 0 && <p className="text-sm text-muted-foreground">No steps were recorded.</p>}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1 overflow-y-auto p-4">
                    {activeStep ? (
                      <>
                        <p className="text-sm font-medium">
                          {activeStep.label}{" "}
                          <span className="font-normal text-muted-foreground">
                            · {activeStep.status}
                            {activeStep.durationMs !== null ? ` in ${formatDuration(activeStep.durationMs)}` : ""}
                          </span>
                        </p>
                        <p className="mt-3 text-xs font-semibold tracking-widest text-muted-foreground">OUTPUT</p>
                        {activeStep.output ? (
                          <pre className="mt-1.5 rounded-lg border p-3 text-xs whitespace-pre-wrap">{activeStep.output}</pre>
                        ) : (
                          <p className="mt-1.5 text-sm text-muted-foreground">No output text.</p>
                        )}
                        {activeStep.tools.length > 0 && (
                          <div className="mt-3 grid gap-1">
                            {activeStep.tools.map((tool) => (
                              <p key={tool.callId} className="text-xs text-muted-foreground">
                                Tool <span className="font-medium text-foreground">{tool.name}</span> — {tool.status}
                                {tool.durationMs !== undefined ? ` · ${formatDuration(tool.durationMs)}` : ""}
                              </p>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-sm text-muted-foreground">Pick a step to see its output.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
