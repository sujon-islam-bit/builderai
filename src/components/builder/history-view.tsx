"use client";

import "@xyflow/react/dist/style.css";

import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider } from "@xyflow/react";
import { ClockIcon, DownloadIcon, HistoryIcon, MoreHorizontalIcon, RocketIcon, XIcon } from "lucide-react";
import Link from "next/link";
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
import type { AgentGraph } from "@/lib/agents/schema";
import {
  cloneAgentVersion,
  getAgentVersionGraph,
  publishAgentVersion,
  restoreAgentVersion,
} from "@/lib/actions/versions";
import { cn } from "@/lib/utils";
import { graphToFlow } from "./flow-types";
import { nodeTypes } from "./nodes/flow-nodes";

export interface HistoryVersion {
  id: string;
  label: string;
  kind: string;
  createdAt: string;
}

interface HistoryViewProps {
  agent: { id: string; name: string; published: boolean; updatedAt: string };
  authorName: string;
  versions: HistoryVersion[];
  selectedId: string; // "current" or a version id
  selectedGraph: AgentGraph;
  tab: "versions" | "timeline";
}

function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function VersionActions({
  agentId,
  agentName,
  version,
  onDone,
}: {
  agentId: string;
  agentName: string;
  version: HistoryVersion;
  onDone: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  function run(label: string, fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setBusy(true);
    void fn().then((result) => {
      setBusy(false);
      if (result.ok) {
        toast.success(label);
        if (after) after();
        else onDone();
      } else {
        toast.error("Something went wrong", { description: result.error ?? "Try again in a moment." });
      }
    });
  }

  function download() {
    void getAgentVersionGraph(agentId, version.id).then((result) => {
      if (!result.ok) {
        toast.error("Could not download", { description: result.error });
        return;
      }
      const blob = new Blob([JSON.stringify(result.data.graph, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${agentName.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "workflow"}-${version.label.replace(/\s+/g, "-").toLowerCase()}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${version.label}`}
          disabled={busy}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          <MoreHorizontalIcon className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onClick={() => run("Version restored — it's now on the canvas", () => restoreAgentVersion(agentId, version.id))}>
          Restore version
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => run("Version published — it's live now", () => publishAgentVersion(agentId, version.id))}>
          Publish version
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            setBusy(true);
            void cloneAgentVersion(agentId, version.id).then((result) => {
              setBusy(false);
              if (result.ok) {
                toast.success("Cloned into a new workflow");
                router.push(`/agents/${result.data.id}`);
              } else {
                toast.error("Could not clone", { description: result.error });
              }
            });
          }}
        >
          Clone to new workflow
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={`/agents/${agentId}/history?v=${version.id}`} target="_blank" rel="noreferrer">
            Open version in new tab
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={download}>
          <DownloadIcon className="size-4" /> Download
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function HistoryCanvas({ graph }: { graph: AgentGraph }) {
  const flow = graphToFlow(graph);
  return (
    <ReactFlowProvider>
      <ReactFlow
        nodes={flow.nodes}
        edges={flow.edges}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        fitView
        fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
        minZoom={0.2}
        maxZoom={2}
      >
        <Background variant={BackgroundVariant.Dots} gap={28} size={1.1} />
      </ReactFlow>
    </ReactFlowProvider>
  );
}

export function HistoryView({ agent, authorName, versions, selectedId, selectedGraph, tab }: HistoryViewProps) {
  const router = useRouter();
  const refresh = () => router.refresh();
  const selectedVersion = versions.find((v) => v.id === selectedId) ?? null;
  const publishVersions = versions.filter((v) => v.kind === "publish");
  const base = `/agents/${agent.id}/history`;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background dark:bg-[#121212]">
      {/* Header: name, tabs, close (n8n's version-history view) */}
      <div className="flex h-[65px] shrink-0 items-center gap-3 border-b px-4">
        <HistoryIcon className="size-5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate text-[15px] font-medium">{agent.name}</span>
        <div className="mx-auto flex items-center gap-1 rounded-full bg-[#e5e5e5] p-1 dark:bg-neutral-800">
          <Link
            href={`${base}?tab=versions`}
            className={cn(
              "rounded-full px-3.5 py-1 text-[13px]",
              tab === "versions" ? "bg-card font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Versions
          </Link>
          <Link
            href={`${base}?tab=timeline`}
            className={cn(
              "rounded-full px-3.5 py-1 text-[13px]",
              tab === "timeline" ? "bg-card font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Publish Timeline
          </Link>
        </div>
        <Link
          href={`/agents/${agent.id}`}
          aria-label="Back to editor"
          className="shrink-0 rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <XIcon className="size-5" />
        </Link>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Read-only canvas of the selected snapshot (hatched, like n8n) */}
        <div className="relative min-h-[42vh] min-w-0 flex-1 bg-[#f5f5f5] dark:bg-[#121212] lg:min-h-0">
          <HistoryCanvas graph={selectedGraph} />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.35]"
            style={{
              backgroundImage:
                "repeating-linear-gradient(45deg, rgba(120,120,120,0.10) 0 10px, transparent 10px 20px)",
            }}
          />
          <div className="absolute top-3 left-3 z-10 flex items-center gap-2 rounded-full border bg-card py-1 pr-2 pl-3 text-xs shadow-sm">
            {selectedVersion ? (
              <>
                <ClockIcon className="size-3.5 text-muted-foreground" />
                <span className="font-medium">{selectedVersion.label}</span>
                <span className="text-muted-foreground">{formatWhen(selectedVersion.createdAt)}</span>
                <VersionActions agentId={agent.id} agentName={agent.name} version={selectedVersion} onDone={refresh} />
              </>
            ) : (
              <>
                <span className="size-2 rounded-full bg-emerald-500" />
                <span className="font-medium">Current changes</span>
                <span className="text-muted-foreground">the canvas as it is now</span>
              </>
            )}
          </div>
        </div>

        {/* Right panel: the version list */}
        <aside className="flex w-full shrink-0 flex-col overflow-y-auto border-t lg:w-80 lg:border-t-0 lg:border-l">
          {tab === "versions" ? (
            <>
              <Link
                href={`${base}?tab=versions`}
                className={cn(
                  "flex items-center gap-3 border-b px-4 py-3 hover:bg-muted/50",
                  selectedId === "current" && "bg-muted/60",
                )}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[13px] font-semibold text-brand">
                  {authorName.slice(0, 1).toUpperCase() || "Y"}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">Current changes</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {authorName} · {formatWhen(agent.updatedAt)}
                  </span>
                </span>
                {agent.published && (
                  <span className="ml-auto shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Published
                  </span>
                )}
              </Link>
              <p className="border-b px-4 py-2.5 text-xs text-muted-foreground">
                Every save keeps the canvas it replaced, so you can go back any time. We keep the latest 50 versions of
                each workflow.
              </p>
              {versions.length === 0 && (
                <p className="px-4 py-6 text-sm text-muted-foreground">
                  No earlier versions yet. Change something on the canvas and save — the old canvas will appear here.
                </p>
              )}
              {versions.map((version) => (
                <div
                  key={version.id}
                  className={cn(
                    "flex items-center gap-2 border-b px-4 py-3",
                    version.id === selectedId ? "bg-muted/60" : "hover:bg-muted/50",
                  )}
                >
                  <Link href={`${base}?tab=versions&v=${version.id}`} className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{version.label}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {authorName} · {formatWhen(version.createdAt)}
                      {version.kind === "publish" ? " · published" : ""}
                    </span>
                  </Link>
                  <VersionActions agentId={agent.id} agentName={agent.name} version={version} onDone={refresh} />
                </div>
              ))}
            </>
          ) : (
            <>
              {publishVersions.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-10 text-center">
                  <RocketIcon className="size-6 text-muted-foreground" />
                  <p className="mt-3 text-sm text-muted-foreground">This workflow has no publish history yet.</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Publish it from the editor and the moment will be recorded here.
                  </p>
                </div>
              ) : (
                publishVersions.map((version) => (
                  <div key={version.id} className="flex items-center gap-2 border-b px-4 py-3">
                    <RocketIcon className="size-4 shrink-0 text-emerald-500" />
                    <Link href={`${base}?tab=timeline&v=${version.id}`} className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">Published · {version.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {authorName} · {formatWhen(version.createdAt)}
                      </span>
                    </Link>
                    <VersionActions agentId={agent.id} agentName={agent.name} version={version} onDone={refresh} />
                  </div>
                ))
              )}
              <div className="px-4 py-3">
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link href={`/agents/${agent.id}`}>Open the editor to publish</Link>
                </Button>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
