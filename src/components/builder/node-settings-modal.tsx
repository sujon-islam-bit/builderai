"use client";

import { PlayIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { LatestRunInfo } from "@/lib/actions/runs";
import { cn } from "@/lib/utils";
import type { FlowEdge, FlowNode } from "./flow-types";
import { NODE_ACCENTS } from "./nodes/base-node";

interface NodeSettingsModalProps {
  node: FlowNode;
  nodes: FlowNode[];
  edges: FlowEdge[];
  latestRun: LatestRunInfo | null;
  /** The node's config form (ConfigPanel, bare) for the Parameters tab. */
  configPanel: React.ReactNode;
  onClose: () => void;
  onUpdateData: (nodeId: string, patch: Record<string, unknown>) => void;
  onExecuteStep: () => void;
}

function nodeLabel(node: FlowNode): string {
  const data = node.data as unknown as Record<string, unknown>;
  return typeof data.label === "string" ? data.label : NODE_ACCENTS[node.type as keyof typeof NODE_ACCENTS]?.label ?? node.type ?? "Node";
}

/**
 * The node settings view, structured like n8n's: a near-full-screen overlay
 * with INPUT (upstream steps) | Parameters/Settings | OUTPUT (last run).
 */
export function NodeSettingsModal(props: NodeSettingsModalProps) {
  const { node, nodes, edges, latestRun } = props;
  const [tab, setTab] = useState<"parameters" | "settings">("parameters");
  const accent = NODE_ACCENTS[node.type as keyof typeof NODE_ACCENTS];
  const data = node.data as unknown as Record<string, unknown>;
  const notes = typeof data.notes === "string" ? data.notes : "";

  const predecessors = edges
    .filter((e) => e.target === node.id)
    .map((e) => nodes.find((n) => n.id === e.source))
    .filter((n): n is FlowNode => Boolean(n));
  const ownStep = latestRun?.steps.find((s) => s.nodeId === node.id);

  return (
    <div className="fixed inset-0 z-50 flex bg-black/40" role="dialog" aria-modal="true" aria-label={`${nodeLabel(node)} settings`}>
      <div className="m-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-background shadow-2xl sm:m-5">
        <div className="flex h-11 shrink-0 items-center gap-2 border-b px-4">
          <span className={cn("rounded-md px-2 py-0.5 text-[11px] font-semibold", accent?.tile)}>{accent?.label}</span>
          <span className="truncate text-[15px] font-semibold">{nodeLabel(node)}</span>
          <div className="ml-auto flex items-center gap-1">
            <Button size="sm" className="rounded-full bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200" onClick={props.onExecuteStep}>
              <PlayIcon /> Execute step
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={props.onClose} aria-label="Close settings">
              <XIcon />
            </Button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 md:grid-cols-[1fr_420px_1fr]">
          {/* INPUT */}
          <section className="hidden min-h-0 flex-col overflow-y-auto p-4 md:flex">
            <h3 className="text-xs font-semibold tracking-widest text-muted-foreground">INPUT</h3>
            <div className="mt-3 grid gap-2">
              {predecessors.map((pred) => {
                const step = latestRun?.steps.find((s) => s.nodeId === pred.id);
                return (
                  <div key={pred.id} className="rounded-lg border p-2.5">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-semibold", NODE_ACCENTS[pred.type as keyof typeof NODE_ACCENTS]?.tile)}>
                        {NODE_ACCENTS[pred.type as keyof typeof NODE_ACCENTS]?.label}
                      </span>
                      {nodeLabel(pred)}
                    </div>
                    {step?.output ? (
                      <p className="mt-1.5 line-clamp-3 text-xs whitespace-pre-wrap text-muted-foreground">{step.output}</p>
                    ) : (
                      <p className="mt-1.5 text-xs text-muted-foreground">No output from the last run.</p>
                    )}
                  </div>
                );
              })}
              {predecessors.length === 0 && <p className="text-sm text-muted-foreground">Nothing flows into this step.</p>}
              <div className="rounded-lg border border-dashed p-2.5 text-sm text-muted-foreground">Variables and context</div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              The fields above come from the last successful execution. Execute the workflow to refresh them.
            </p>
          </section>

          {/* PARAMETERS / SETTINGS */}
          <section className="flex min-h-0 flex-col overflow-y-auto border-x">
            <div className="flex shrink-0 items-center gap-4 border-b px-4">
              <button
                type="button"
                onClick={() => setTab("parameters")}
                className={cn("border-b-[3px] py-2.5 text-sm", tab === "parameters" ? "border-foreground font-medium" : "border-transparent text-muted-foreground")}
              >
                Parameters
              </button>
              <button
                type="button"
                onClick={() => setTab("settings")}
                className={cn("border-b-[3px] py-2.5 text-sm", tab === "settings" ? "border-foreground font-medium" : "border-transparent text-muted-foreground")}
              >
                Settings
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {tab === "parameters" ? (
                props.configPanel
              ) : (
                <div className="grid gap-5">
                  <div className="grid gap-2">
                    <Label htmlFor="node-notes">Notes</Label>
                    <Textarea
                      id="node-notes"
                      value={notes}
                      onChange={(e) => props.onUpdateData(node.id, { notes: e.target.value })}
                      placeholder="A note for anyone reading this workflow…"
                      className="min-h-28"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    The note is saved with the node. Showing it on the canvas arrives with the sticky-notes phase; more per-node settings
                    (retry on fail, on error) arrive with their engine phase of the clone.
                  </p>
                </div>
              )}
            </div>
            <div className="shrink-0 border-t px-4 py-2 text-center">
              <span className="text-xs text-muted-foreground">
                {accent?.label} node version 1.0 · 💡 I wish this node would...
              </span>
            </div>
          </section>

          {/* OUTPUT */}
          <section className="hidden min-h-0 flex-col overflow-y-auto p-4 md:flex">
            <h3 className="text-xs font-semibold tracking-widest text-muted-foreground">OUTPUT</h3>
            {ownStep ? (
              <div className="mt-3 grid gap-2">
                <span
                  className={cn(
                    "w-fit rounded-full px-2 py-0.5 text-[11px] font-medium",
                    ownStep.status === "success" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-muted text-muted-foreground",
                  )}
                >
                  {ownStep.status} · last run
                </span>
                {ownStep.output ? (
                  <pre className="rounded-lg border p-3 text-xs whitespace-pre-wrap">{ownStep.output}</pre>
                ) : (
                  <p className="text-sm text-muted-foreground">This step produced no text output in the last run.</p>
                )}
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
                <p className="text-sm font-medium">No output data</p>
                <Button variant="outline" size="sm" className="rounded-full" onClick={props.onExecuteStep}>
                  Execute step
                </Button>
                <p className="text-xs text-muted-foreground">or set mock data</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
