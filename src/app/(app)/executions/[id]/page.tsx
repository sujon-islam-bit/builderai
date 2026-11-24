import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon, MessageSquareIcon, WorkflowIcon, XCircleIcon } from "lucide-react";
import { Markdown } from "@/components/chat/markdown";
import { RunStatusBadge, triggerLabel } from "@/components/runs/run-status";
import { RunSteps } from "@/components/runs/run-steps";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDuration, formatTokens } from "@/lib/format";
import { getRun } from "@/lib/runs/queries";
import { requireUser } from "@/lib/session";
import { safeTimeZone, TIME_ZONE_COOKIE } from "@/lib/time-zone";

export const metadata: Metadata = { title: "Run details", robots: { index: false, follow: false } };

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-medium tabular-nums">{children}</dd>
    </div>
  );
}

/** Reads params, the session and the run, so it streams in behind Suspense. */
async function RunDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const run = await getRun(user.id, id);
  if (!run) notFound();

  const timeZone = safeTimeZone((await cookies()).get(TIME_ZONE_COOKIE)?.value);
  const started = new Date(run.startedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "medium", timeZone });
  return (
    <>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{run.agentName}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <RunStatusBadge status={run.status} className="text-foreground" />
            <span>·</span>
            <time dateTime={run.startedAt}>{started}</time>
            <span>·</span>
            <span>{triggerLabel(run.trigger)}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {run.conversationId && (
            <Button variant="outline" asChild>
              <Link href={`/assistant?c=${run.conversationId}`}>
                <MessageSquareIcon /> Open chat
              </Link>
            </Button>
          )}
          {run.agentExists && run.agentId ? (
            <Button variant="outline" asChild>
              <Link href={`/agents/${run.agentId}`}>
                <WorkflowIcon /> Open agent
              </Link>
            </Button>
          ) : (
            <span className="self-center text-sm text-muted-foreground">This agent was deleted.</span>
          )}
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-4 rounded-xl border bg-card px-4 py-3 sm:grid-cols-5">
        <Stat label="Run time">{run.durationMs === null ? "—" : formatDuration(run.durationMs)}</Stat>
        <Stat label="Steps">{run.steps.length}</Stat>
        <Stat label="Tokens in">{formatTokens(run.inputTokens)}</Stat>
        <Stat label="Tokens out">{formatTokens(run.outputTokens)}</Stat>
        <Stat label="Credits used">{run.creditsUsed}</Stat>
      </dl>

      {run.error && (
        <div role="alert" className="mt-6 flex items-start gap-3 rounded-xl border border-[#d03b3b]/30 bg-[#d03b3b]/5 px-4 py-3 text-sm">
          <XCircleIcon className="mt-0.5 size-4 shrink-0 text-[#d03b3b]" />
          <div>
            <p className="font-medium">The run failed</p>
            <p className="mt-0.5 text-muted-foreground">{run.error}</p>
          </div>
        </div>
      )}

      <section className="mt-6">
        <h2 className="text-sm font-medium">Input</h2>
        <p className="mt-2 rounded-xl border bg-card px-4 py-3 text-sm whitespace-pre-wrap wrap-anywhere">{run.input}</p>
      </section>

      <section className="mt-6">
        <h2 className="text-sm font-medium">Steps</h2>
        <div className="mt-2">
          <RunSteps steps={run.steps} totalMs={run.durationMs ?? 0} status={run.status} />
        </div>
      </section>

      {run.output && (
        <section className="mt-6">
          <h2 className="text-sm font-medium">Reply</h2>
          <div className="mt-2 rounded-xl border bg-card px-4 py-3">
            <Markdown>{run.output}</Markdown>
          </div>
        </section>
      )}
    </>
  );
}

function DetailsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading run">
      <Skeleton className="mt-4 h-8 w-64" />
      <Skeleton className="mt-2 h-4 w-80" />
      <Skeleton className="mt-6 h-16 w-full rounded-xl" />
      <div className="mt-6 grid gap-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-20 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

export default function RunPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <Link href="/executions" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Executions
      </Link>
      <Suspense fallback={<DetailsSkeleton />}>
        <RunDetails params={params} />
      </Suspense>
    </div>
  );
}
