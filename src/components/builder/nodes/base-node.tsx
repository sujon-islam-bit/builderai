"use client";

import { AlertTriangleIcon, CheckIcon, Loader2Icon, type LucideIcon, OctagonXIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { NodeKind } from "@/lib/agents/schema";
import { cn } from "@/lib/utils";
import { useNodeUiState } from "../builder-context";

/** Accent colors per node kind, shared by the canvas and the palette. */
export const NODE_ACCENTS: Record<NodeKind, { tile: string; ring: string; label: string }> = {
  start: { tile: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400", ring: "border-emerald-500/40", label: "Start" },
  agent: { tile: "bg-brand/12 text-brand", ring: "border-brand/40", label: "Agent" },
  tool: { tile: "bg-amber-500/12 text-amber-600 dark:text-amber-400", ring: "border-amber-500/40", label: "Tool" },
  router: { tile: "bg-sky-500/12 text-sky-600 dark:text-sky-400", ring: "border-sky-500/40", label: "Router" },
  end: { tile: "bg-rose-500/12 text-rose-600 dark:text-rose-400", ring: "border-rose-500/40", label: "End" },
  if: { tile: "bg-violet-500/12 text-violet-600 dark:text-violet-400", ring: "border-violet-500/40", label: "If" },
  switch: { tile: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400", ring: "border-indigo-500/40", label: "Switch" },
  set: { tile: "bg-teal-500/12 text-teal-600 dark:text-teal-400", ring: "border-teal-500/40", label: "Set" },
  code: { tile: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300", ring: "border-zinc-500/40", label: "Code" },
  wait: { tile: "bg-orange-500/12 text-orange-600 dark:text-orange-400", ring: "border-orange-500/40", label: "Wait" },
  loop: { tile: "bg-cyan-500/12 text-cyan-600 dark:text-cyan-400", ring: "border-cyan-500/40", label: "Loop" },
  datetime: { tile: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400", ring: "border-yellow-500/40", label: "Date & Time" },
  merge: { tile: "bg-green-500/12 text-green-600 dark:text-green-400", ring: "border-green-500/40", label: "Merge" },
  noop: { tile: "bg-muted text-muted-foreground", ring: "border-muted-foreground/40", label: "No operation" },
  stop: { tile: "bg-red-500/12 text-red-600 dark:text-red-400", ring: "border-red-500/40", label: "Stop" },
  approval: { tile: "bg-amber-500/15 text-amber-700 dark:text-amber-400", ring: "border-amber-500/40", label: "Approval" },
};

interface BaseNodeProps {
  id: string;
  kind: NodeKind;
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  selected?: boolean;
  className?: string;
  children?: React.ReactNode;
}

/** Shared card chrome: header, selection ring, live run status and validation warnings. */
export function BaseNode({ id, kind, icon: Icon, title, subtitle, selected, className, children }: BaseNodeProps) {
  const { status, issues } = useNodeUiState(id);
  const accent = NODE_ACCENTS[kind];
  const errors = issues.filter((i) => i.level === "error");

  return (
    <div
      className={cn(
        "relative rounded-xl border bg-card text-card-foreground shadow-sm transition-[box-shadow,border-color] duration-200",
        selected && cn("shadow-md ring-2 ring-brand/50", accent.ring),
        status === "running" && "border-brand shadow-lg ring-4 shadow-brand/20 ring-brand/25",
        status === "done" && "border-emerald-500/60",
        status === "error" && "border-destructive ring-2 ring-destructive/30",
        className,
      )}
    >
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <span className={cn("inline-flex size-8 shrink-0 items-center justify-center rounded-lg", accent.tile)}>
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
            {subtitle ?? accent.label}
          </div>
          <div className="truncate text-sm leading-tight font-medium">{title}</div>
        </div>
        {status === "running" && <Loader2Icon className="size-4 shrink-0 animate-spin text-brand" />}
        {status === "done" && <CheckIcon className="size-4 shrink-0 text-emerald-500" />}
        {status === "error" && <OctagonXIcon className="size-4 shrink-0 text-destructive" />}
        {issues.length > 0 && !status && (
          <Tooltip>
            <TooltipTrigger asChild>
              <AlertTriangleIcon
                className={cn("size-4 shrink-0", errors.length ? "text-destructive" : "text-amber-500")}
                aria-label="Node has issues"
              />
            </TooltipTrigger>
            <TooltipContent className="max-w-64">
              <ul className="grid gap-1">
                {issues.map((issue, i) => (
                  <li key={i}>{issue.message}</li>
                ))}
              </ul>
            </TooltipContent>
          </Tooltip>
        )}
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
