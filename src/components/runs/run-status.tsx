import { AlertTriangle, CheckCircle2, Hourglass, LoaderCircle, OctagonX, Square } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { RunDisplayStatus } from "@/lib/runs/queries";
import { cn } from "@/lib/utils";

/**
 * A status is an icon plus a label, never color alone.
 */
const STATUS: Record<RunDisplayStatus, { label: string; icon: LucideIcon; className: string }> = {
  success: { label: "Succeeded", icon: CheckCircle2, className: "text-emerald-600 dark:text-emerald-400" },
  error: { label: "Failed", icon: OctagonX, className: "text-red-600 dark:text-red-400" },
  stopped: { label: "Stopped", icon: Square, className: "text-zinc-500 dark:text-zinc-400" },
  running: { label: "Running", icon: LoaderCircle, className: "animate-spin text-sky-600 dark:text-sky-400" },
  interrupted: { label: "Interrupted", icon: AlertTriangle, className: "text-amber-600 dark:text-amber-400" },
  waiting: { label: "Waiting for approval", icon: Hourglass, className: "text-amber-600 dark:text-amber-400" },
};

export function RunStatusBadge({ status, className }: { status: RunDisplayStatus; className?: string }) {
  const { label, icon: Icon, className: iconClass } = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm whitespace-nowrap", className)}>
      <Icon className={cn("size-4 shrink-0", iconClass)} aria-hidden />
      {label}
    </span>
  );
}

const TRIGGERS: Record<string, string> = {
  builder: "Builder test",
  assistant: "Assistant",
  schedule: "Scheduled",
  workflow: "Workflow run",
};

export function triggerLabel(trigger: string) {
  return TRIGGERS[trigger] ?? trigger;
}
