import { BotIcon, ChevronRightIcon, CircleStopIcon, GitForkIcon, InfoIcon, SquareIcon, TriangleAlertIcon, WrenchIcon, type LucideIcon } from "lucide-react";
import { Markdown } from "@/components/chat/markdown";
import type { NodeKind } from "@/lib/agents/schema";
import { formatDuration, formatTokens } from "@/lib/format";
import type { RunDisplayStatus } from "@/lib/runs/queries";
import type { RunStep, RunStepTool } from "@/lib/runs/steps";
import { cn } from "@/lib/utils";
import { RunStatusBadge } from "./run-status";

const NODE_ICONS: Partial<Record<NodeKind, LucideIcon>> = { agent: BotIcon, router: GitForkIcon, end: SquareIcon };
const NODE_LABELS: Partial<Record<NodeKind, string>> = { agent: "Agent", router: "Router", end: "End" };

function Json({ value }: { value: unknown }) {
  // Large payloads were cut when the run was saved (see capValue in src/lib/runs/steps.ts).
  if (value && typeof value === "object" && "truncated" in value && "preview" in value) {
    return (
      <>
        <pre className="max-h-72 overflow-auto rounded-lg bg-muted/60 p-3 font-mono text-xs whitespace-pre-wrap">{String((value as { preview: string }).preview)}</pre>
        <p className="mt-1 text-xs text-muted-foreground">Truncated: only the first part was saved with the run.</p>
      </>
    );
  }
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  return <pre className="max-h-72 overflow-auto rounded-lg bg-muted/60 p-3 font-mono text-xs whitespace-pre-wrap">{text ?? "-"}</pre>;
}

function ToolCall({ tool }: { tool: RunStepTool }) {
  const status = tool.status === "running" ? "interrupted" : tool.status;
  return (
    <details className="group rounded-lg border bg-background">
      {/* On a narrow screen the timing and status wrap below the name instead of squeezing it. */}
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-2">
          <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
          <WrenchIcon className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate font-mono text-[13px]">{tool.name}</span>
          {tool.server && <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">server</span>}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-3">
          {tool.durationMs !== undefined && <span className="text-xs text-muted-foreground tabular-nums">{formatDuration(tool.durationMs)}</span>}
          <RunStatusBadge status={status} className="text-xs" />
        </span>
      </summary>
      <div className="grid grid-cols-1 gap-3 border-t px-3 py-3 lg:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Input</p>
          <Json value={tool.input} />
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Output</p>
          {tool.output === undefined ? <p className="text-sm text-muted-foreground">No output (the call didn&apos;t finish).</p> : <Json value={tool.output} />}
        </div>
      </div>
    </details>
  );
}

const NO_STEPS: Record<RunDisplayStatus, string> = {
  running: "No steps yet. Refresh to see progress.",
  success: "No steps were recorded for this run.",
  error: "The run failed before its first step.",
  stopped: "The run was stopped before its first step.",
  interrupted: "The run ended before its first step was recorded.",
  waiting: "The run is paused, waiting for an approval in the Inbox.",
};

/** The run's steps in order, with a small timeline bar showing when each one ran. */
export function RunSteps({ steps, totalMs, status }: { steps: RunStep[]; totalMs: number; status: RunDisplayStatus }) {
  if (steps.length === 0) {
    return <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">{NO_STEPS[status]}</p>;
  }
  const total = Math.max(totalMs, 1);

  return (
    <ol className="grid grid-cols-1 gap-3">
      {steps.map((step, index) => {
        const Icon = NODE_ICONS[step.nodeType] ?? CircleStopIcon;
        const left = Math.min(100, (step.startMs / total) * 100);
        const width = Math.max(1.5, Math.min(100 - left, ((step.durationMs ?? 0) / total) * 100));
        return (
          <li key={`${step.nodeId}-${index}`} className="rounded-xl border bg-card">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{step.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {NODE_LABELS[step.nodeType] ?? step.nodeType}
                    {step.model && ` · ${step.model}`}
                    {step.inputTokens + step.outputTokens > 0 && ` · ${formatTokens(step.inputTokens)} in / ${formatTokens(step.outputTokens)} out`}
                  </p>
                </div>
              </div>
              <div className="ml-auto flex items-center gap-3">
                <span className="text-xs text-muted-foreground tabular-nums">{step.durationMs === null ? "—" : formatDuration(step.durationMs)}</span>
                <RunStatusBadge status={step.status} className="text-xs" />
              </div>
              {/* When this step ran, relative to the whole run. */}
              <div className="relative h-1 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
                <div
                  className={cn("absolute inset-y-0 rounded-full", step.status === "error" ? "bg-[#d03b3b]" : "bg-foreground/40")}
                  style={{ left: `${left}%`, width: `${width}%` }}
                />
              </div>
            </div>

            {(step.route || step.output || step.tools.length > 0 || step.notices.length > 0) && (
              <div className="grid grid-cols-1 gap-3 border-t px-4 py-3">
                {step.route && (
                  <p className="text-sm">
                    <span className="text-muted-foreground">Routed to </span>
                    <span className="font-medium">{step.route.label}</span>
                    {step.route.reason && <span className="text-muted-foreground"> — {step.route.reason}</span>}
                  </p>
                )}
                {step.tools.length > 0 && (
                  <div className="grid grid-cols-1 gap-2">
                    {step.tools.map((tool) => (
                      <ToolCall key={tool.callId} tool={tool} />
                    ))}
                  </div>
                )}
                {step.output && <Markdown>{step.output}</Markdown>}
                {step.notices.map((notice, i) => (
                  <p key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    {notice.level === "warning" ? <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-[#c98a00] dark:text-[#fab219]" /> : <InfoIcon className="mt-0.5 size-4 shrink-0" />}
                    {notice.message}
                  </p>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
