"use client";

import { AlertTriangleIcon, CheckIcon, CopyIcon, Loader2Icon, type LucideIcon, OctagonXIcon, Trash2Icon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { NodeKind } from "@/lib/agents/schema";
import { cn } from "@/lib/utils";
import { useNodeActions, useNodeUiState } from "../builder-context";

/** Accent colors per node kind, shared by the canvas and the palette. */
export const NODE_ACCENTS: Record<NodeKind, { tile: string; ring: string; label: string; plain: string }> = {
  start: { tile: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400", ring: "border-emerald-500/40", label: "Start", plain: "text-emerald-600 dark:text-emerald-400" },
  agent: { tile: "bg-brand/12 text-brand", ring: "border-brand/40", label: "Agent", plain: "text-brand" },
  tool: { tile: "bg-amber-500/12 text-amber-600 dark:text-amber-400", ring: "border-amber-500/40", label: "Tool", plain: "text-amber-600 dark:text-amber-400" },
  router: { tile: "bg-sky-500/12 text-sky-600 dark:text-sky-400", ring: "border-sky-500/40", label: "Router", plain: "text-sky-600 dark:text-sky-400" },
  end: { tile: "bg-rose-500/12 text-rose-600 dark:text-rose-400", ring: "border-rose-500/40", label: "End", plain: "text-rose-600 dark:text-rose-400" },
  if: { tile: "bg-violet-500/12 text-violet-600 dark:text-violet-400", ring: "border-violet-500/40", label: "If", plain: "text-violet-600 dark:text-violet-400" },
  switch: { tile: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400", ring: "border-indigo-500/40", label: "Switch", plain: "text-indigo-600 dark:text-indigo-400" },
  set: { tile: "bg-teal-500/12 text-teal-600 dark:text-teal-400", ring: "border-teal-500/40", label: "Set", plain: "text-teal-600 dark:text-teal-400" },
  code: { tile: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300", ring: "border-zinc-500/40", label: "Code", plain: "text-zinc-600 dark:text-zinc-300" },
  wait: { tile: "bg-orange-500/12 text-orange-600 dark:text-orange-400", ring: "border-orange-500/40", label: "Wait", plain: "text-orange-600 dark:text-orange-400" },
  loop: { tile: "bg-cyan-500/12 text-cyan-600 dark:text-cyan-400", ring: "border-cyan-500/40", label: "Loop", plain: "text-cyan-600 dark:text-cyan-400" },
  datetime: { tile: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400", ring: "border-yellow-500/40", label: "Date & Time", plain: "text-yellow-700 dark:text-yellow-400" },
  merge: { tile: "bg-green-500/12 text-green-600 dark:text-green-400", ring: "border-green-500/40", label: "Merge", plain: "text-green-600 dark:text-green-400" },
  noop: { tile: "bg-muted text-muted-foreground", ring: "border-muted-foreground/40", label: "No operation", plain: "text-muted-foreground" },
  stop: { tile: "bg-red-500/12 text-red-600 dark:text-red-400", ring: "border-red-500/40", label: "Stop", plain: "text-red-600 dark:text-red-400" },
  approval: { tile: "bg-amber-500/15 text-amber-700 dark:text-amber-400", ring: "border-amber-500/40", label: "Approval", plain: "text-amber-700 dark:text-amber-400" },
  gmail: { tile: "bg-red-500/12 text-red-600 dark:text-red-400", ring: "border-red-500/40", label: "Gmail", plain: "text-red-600 dark:text-red-400" },
  googlesheets: { tile: "bg-green-600/12 text-green-700 dark:text-green-400", ring: "border-green-600/40", label: "Google Sheets", plain: "text-green-700 dark:text-green-400" },
  webhook: { tile: "bg-fuchsia-500/12 text-fuchsia-600 dark:text-fuchsia-400", ring: "border-fuchsia-500/40", label: "Webhook", plain: "text-fuchsia-600 dark:text-fuchsia-400" },
  form: { tile: "bg-blue-500/12 text-blue-600 dark:text-blue-400", ring: "border-blue-500/40", label: "Form", plain: "text-blue-600 dark:text-blue-400" },
  classifier: { tile: "bg-purple-500/12 text-purple-600 dark:text-purple-400", ring: "border-purple-500/40", label: "Text Classifier", plain: "text-purple-600 dark:text-purple-400" },
  extractor: { tile: "bg-emerald-600/12 text-emerald-700 dark:text-emerald-400", ring: "border-emerald-600/40", label: "Information Extractor", plain: "text-emerald-700 dark:text-emerald-400" },
  summarizer: { tile: "bg-amber-500/12 text-amber-700 dark:text-amber-400", ring: "border-amber-500/40", label: "Summarize Text", plain: "text-amber-700 dark:text-amber-400" },
  aggregate: { tile: "bg-stone-500/15 text-stone-600 dark:text-stone-300", ring: "border-stone-500/40", label: "Summarize", plain: "text-stone-600 dark:text-stone-300" },
  filter: { tile: "bg-sky-500/12 text-sky-600 dark:text-sky-400", ring: "border-sky-500/40", label: "Filter", plain: "text-sky-600 dark:text-sky-400" },
  limit: { tile: "bg-teal-500/12 text-teal-600 dark:text-teal-400", ring: "border-teal-500/40", label: "Limit", plain: "text-teal-600 dark:text-teal-400" },
  dedupe: { tile: "bg-cyan-500/12 text-cyan-600 dark:text-cyan-400", ring: "border-cyan-500/40", label: "Remove Duplicates", plain: "text-cyan-600 dark:text-cyan-400" },
  splitout: { tile: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400", ring: "border-indigo-500/40", label: "Split Out", plain: "text-indigo-600 dark:text-indigo-400" },
  sort: { tile: "bg-blue-500/12 text-blue-600 dark:text-blue-400", ring: "border-blue-500/40", label: "Sort", plain: "text-blue-600 dark:text-blue-400" },
  renamekeys: { tile: "bg-slate-500/12 text-slate-600 dark:text-slate-300", ring: "border-slate-500/40", label: "Rename Keys", plain: "text-slate-600 dark:text-slate-300" },
  html: { tile: "bg-orange-500/12 text-orange-600 dark:text-orange-400", ring: "border-orange-500/40", label: "HTML", plain: "text-orange-600 dark:text-orange-400" },
  markdown: { tile: "bg-neutral-500/12 text-neutral-600 dark:text-neutral-300", ring: "border-neutral-500/40", label: "Markdown", plain: "text-neutral-600 dark:text-neutral-300" },
  xml: { tile: "bg-lime-600/12 text-lime-700 dark:text-lime-400", ring: "border-lime-600/40", label: "XML", plain: "text-lime-700 dark:text-lime-400" },
  crypto: { tile: "bg-rose-500/12 text-rose-600 dark:text-rose-400", ring: "border-rose-500/40", label: "Crypto", plain: "text-rose-600 dark:text-rose-400" },
  tofile: { tile: "bg-fuchsia-500/12 text-fuchsia-600 dark:text-fuchsia-400", ring: "border-fuchsia-500/40", label: "Convert to File", plain: "text-fuchsia-600 dark:text-fuchsia-400" },
  fromfile: { tile: "bg-violet-500/12 text-violet-600 dark:text-violet-400", ring: "border-violet-500/40", label: "Extract from File", plain: "text-violet-600 dark:text-violet-400" },
  compression: { tile: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400", ring: "border-yellow-500/40", label: "Compression", plain: "text-yellow-700 dark:text-yellow-400" },
  editimage: { tile: "bg-pink-500/12 text-pink-600 dark:text-pink-400", ring: "border-pink-500/40", label: "Edit Image", plain: "text-pink-600 dark:text-pink-400" },
  datatable: { tile: "bg-teal-500/12 text-teal-600 dark:text-teal-400", ring: "border-teal-500/40", label: "Data Table", plain: "text-teal-600 dark:text-teal-400" },
  evaluationtrigger: { tile: "bg-amber-500/15 text-amber-700 dark:text-amber-400", ring: "border-amber-500/40", label: "Evaluation Trigger", plain: "text-amber-700 dark:text-amber-400" },
  evaluation: { tile: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400", ring: "border-indigo-500/40", label: "Evaluation", plain: "text-indigo-600 dark:text-indigo-400" },
};

interface BaseNodeProps {
  id: string;
  kind: NodeKind;
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  selected?: boolean;
  className?: string;
  /** "card" = wide card with content rows (Agent, Tool). "icon" = n8n-style
      square icon card with the name below it. */
  variant?: "card" | "icon";
  children?: React.ReactNode;
}

function StatusBadge({ id }: { id: string }) {
  const { status, issues } = useNodeUiState(id);
  const errors = issues.filter((i) => i.level === "error");
  if (status === "running") return <Loader2Icon className="size-4 animate-spin text-brand" />;
  if (status === "done") return <CheckIcon className="size-4 text-emerald-500" />;
  if (status === "error") return <OctagonXIcon className="size-4 text-destructive" />;
  if (issues.length > 0) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <AlertTriangleIcon className={cn("size-4", errors.length ? "text-destructive" : "text-amber-500")} aria-label="Node has issues" />
        </TooltipTrigger>
        <TooltipContent className="max-w-64">
          <ul className="grid gap-1">
            {issues.map((issue, i) => (
              <li key={i}>{issue.message}</li>
            ))}
          </ul>
        </TooltipContent>
      </Tooltip>
    );
  }
  return null;
}

/** Shared card chrome: selection ring, live run status and validation warnings. */
export function BaseNode({ id, kind, icon: Icon, title, subtitle, selected, className, variant = "card", children }: BaseNodeProps) {
  const { status } = useNodeUiState(id);
  const { onDuplicateNode, onDeleteNode } = useNodeActions();
  const accent = NODE_ACCENTS[kind];
  const caption = subtitle ?? accent.label;

  if (variant === "icon") {
    return (
      <div className={cn("relative flex w-[124px] flex-col items-center", className)}>
        {selected && (
          <div className="nodrag absolute -top-12 left-1/2 z-10 flex -translate-x-1/2 gap-0.5 rounded-full border bg-card p-1 shadow-md">
            <button
              type="button"
              title="Duplicate"
              onClick={(e) => {
                e.stopPropagation();
                onDuplicateNode?.(id);
              }}
              className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <CopyIcon className="size-3.5" />
            </button>
            <button
              type="button"
              title="Delete"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteNode?.(id);
              }}
              className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
            >
              <Trash2Icon className="size-3.5" />
            </button>
          </div>
        )}
        <div
          className={cn(
            "relative grid size-[92px] shrink-0 place-items-center rounded-2xl border bg-card shadow-sm transition-[box-shadow,border-color] duration-200",
            selected && cn("shadow-md ring-2 ring-brand/40", accent.ring),
            status === "running" && "border-brand shadow-lg ring-4 shadow-brand/20 ring-brand/25",
            status === "done" && "border-emerald-500/60",
            status === "error" && "border-destructive ring-2 ring-destructive/30",
          )}
        >
          <Icon className={cn("size-10", accent.plain)} strokeWidth={1.5} />
          <span className="absolute -top-2 -right-2 rounded-full bg-card p-0.5">
            <StatusBadge id={id} />
          </span>
          {children}
        </div>
        <div className="mt-2 w-full text-center">
          <div className="text-[15px] leading-tight font-semibold break-words">{title}</div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">{caption}</div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative rounded-2xl border bg-card text-card-foreground shadow-sm transition-[box-shadow,border-color] duration-200",
        selected && cn("shadow-md ring-2 ring-brand/50", accent.ring),
        status === "running" && "border-brand shadow-lg ring-4 shadow-brand/20 ring-brand/25",
        status === "done" && "border-emerald-500/60",
        status === "error" && "border-destructive ring-2 ring-destructive/30",
        className,
      )}
    >
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-xl", accent.tile)}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] leading-tight font-semibold">{title}</div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">{caption}</div>
        </div>
        <StatusBadge id={id} />
      </div>
      {children}
    </div>
  );
}

export function HandleLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("pointer-events-none text-[10px] font-medium text-muted-foreground", className)}>{children}</span>
  );
}
