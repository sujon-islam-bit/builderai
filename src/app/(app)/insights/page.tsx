import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { ChartColumnIcon, XCircleIcon } from "lucide-react";
import { RunsChart } from "@/components/insights/runs-chart";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDuration, formatTokens, plural } from "@/lib/format";
import { getInsights, INSIGHT_RANGES } from "@/lib/runs/queries";
import { requireUser } from "@/lib/session";
import { safeTimeZone, TIME_ZONE_COOKIE, zoneLabel } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Insights", robots: { index: false, follow: false } };

type InsightsSearchParams = Promise<{ days?: string }>;

function rangeFrom(value: string | undefined) {
  const days = Number(value);
  return (INSIGHT_RANGES as readonly number[]).includes(days) ? days : 7;
}

/** A headline number. Large figures stay in proportional digits; the note carries context. */
function StatTile({ label, value, note, icon }: { label: string; value: string; note?: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {note && <p className="mt-0.5 text-xs text-pretty text-muted-foreground">{note}</p>}
    </div>
  );
}

/** A ranked list: name, a thin bar on one baseline (one hue), and the figures. */
function RankedRow({ name, href, value, max, detail }: { name: string; href?: string; value: number; max: number; detail: string }) {
  return (
    <li className="grid gap-1.5">
      {/* When space is short the figures wrap under the name instead of squeezing it. */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
        {href ? (
          <Link href={href} className="min-w-0 truncate font-medium hover:underline">
            {name}
          </Link>
        ) : (
          <span className="min-w-0 truncate font-medium">{name}</span>
        )}
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{detail}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div
          className="h-full rounded-full bg-foreground/45"
          style={{ width: `${max ? Math.max(2, (value / max) * 100) : 0}%` }}
        />
      </div>
    </li>
  );
}

/** Reads the session and runs, so it streams in behind Suspense. */
async function InsightsBody({ searchParams }: { searchParams: InsightsSearchParams }) {
  const days = rangeFrom((await searchParams).days);
  const user = await requireUser();
  const timeZone = safeTimeZone((await cookies()).get(TIME_ZONE_COOKIE)?.value);
  const insights = await getInsights(user.id, days, timeZone);
  const { totals } = insights;

  if (totals.runs === 0 && insights.previousRuns === 0) {
    return (
      <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed px-6 py-16 text-center">
        <span className="inline-flex size-11 items-center justify-center rounded-xl bg-muted">
          <ChartColumnIcon className="size-5 text-muted-foreground" />
        </span>
        <p className="mt-4 font-medium">No runs in the last {days} days</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">Insights fill in as your agents answer chats. Send a message to get the first numbers.</p>
        <Button className="mt-5" variant="outline" asChild>
          <Link href="/assistant">Ask the Assistant</Link>
        </Button>
      </div>
    );
  }

  const finished = totals.success + totals.errors;
  const successRate = finished ? Math.round((totals.success / finished) * 100) : null;
  const delta = totals.runs - insights.previousRuns;
  const deltaNote =
    delta === 0 ? `Same as the ${days} days before` : `${delta > 0 ? "+" : "–"}${Math.abs(delta).toLocaleString("en-US")} vs the ${days} days before`;
  const maxAgentRuns = Math.max(0, ...insights.topAgents.map((a) => a.runs));
  const maxToolCalls = Math.max(0, ...insights.topTools.map((t) => t.calls));

  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatTile label="Runs" value={totals.runs.toLocaleString("en-US")} note={deltaNote} />
        <StatTile label="Success rate" value={successRate === null ? "–" : `${successRate}%`} note={`${totals.success} of ${plural(finished, "finished run")}`} />
        <StatTile
          label="Failed"
          value={totals.errors.toLocaleString("en-US")}
          note={totals.stopped ? `${totals.stopped} stopped by hand` : "No runs stopped by hand"}
          icon={<XCircleIcon className="size-3.5 text-[#d03b3b]" aria-hidden />}
        />
        <StatTile label="Median run time" value={totals.medianMs ? formatDuration(totals.medianMs) : "–"} />
        <StatTile label="Tokens" value={formatTokens(totals.inputTokens + totals.outputTokens)} note={`${formatTokens(totals.inputTokens)} in · ${formatTokens(totals.outputTokens)} out`} />
        <StatTile label="Credits used" value={totals.credits.toLocaleString("en-US")} note="No reply, no charge" />
      </div>

      <section className="mt-6 rounded-xl border bg-card p-4">
        <h2 className="text-sm font-medium">Runs per day</h2>
        <p className="text-xs text-muted-foreground">
          Last {days} days, by outcome. Days in {zoneLabel(insights.timeZone)}.
        </p>
        <div className="mt-4">
          <RunsChart data={insights.perDay} />
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-4">
          <h2 className="text-sm font-medium">Most used agents</h2>
          <p className="text-xs text-muted-foreground">Runs, failures and average run time.</p>
          {insights.topAgents.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No runs in this period.</p>
          ) : (
            <ol className="mt-4 grid gap-4">
              {insights.topAgents.map((agent) => (
                <RankedRow
                  key={`${agent.agentId ?? "deleted"}-${agent.name}`}
                  name={agent.agentId ? agent.name : `${agent.name} (deleted)`}
                  href={agent.agentId ? `/executions?agent=${agent.agentId}` : undefined}
                  value={agent.runs}
                  max={maxAgentRuns}
                  detail={`${plural(agent.runs, "run")} · ${agent.errors} failed · ${formatDuration(agent.avgMs)} avg · ${formatTokens(agent.tokens)} tokens`}
                />
              ))}
            </ol>
          )}
        </section>

        <section className="rounded-xl border bg-card p-4">
          <h2 className="text-sm font-medium">Most used tools</h2>
          <p className="text-xs text-muted-foreground">Tool calls across all runs, and how many failed.</p>
          {insights.topTools.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No tool calls in this period.</p>
          ) : (
            <ol className="mt-4 grid gap-4">
              {insights.topTools.map((tool) => (
                <RankedRow
                  key={tool.name}
                  name={tool.name}
                  value={tool.calls}
                  max={maxToolCalls}
                  detail={`${plural(tool.calls, "call")} · ${tool.errors} failed`}
                />
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}

function InsightsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading insights">
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="mt-6 h-72 w-full rounded-xl" />
    </div>
  );
}

/** The range picker only links (no client code): ?days=7|30|90. */
async function RangePicker({ searchParams }: { searchParams: InsightsSearchParams }) {
  const days = rangeFrom((await searchParams).days);
  return (
    <nav aria-label="Time range" className="inline-flex rounded-lg border p-0.5 text-sm">
      {INSIGHT_RANGES.map((range) => (
        <Link
          key={range}
          href={range === 7 ? "/insights" : `/insights?days=${range}`}
          aria-current={range === days ? "page" : undefined}
          className={cn("rounded-md px-3 py-1 whitespace-nowrap", range === days ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground")}
        >
          {range} days
        </Link>
      ))}
    </nav>
  );
}

export default function InsightsPage({ searchParams }: { searchParams: InsightsSearchParams }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Insights</h1>
          <p className="mt-1 text-sm text-muted-foreground">How your agents are doing: runs, failures, speed and usage.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Suspense fallback={<Skeleton className="h-8 w-56 rounded-lg" />}>
            <RangePicker searchParams={searchParams} />
          </Suspense>
          <Button variant="outline" asChild>
            <Link href="/executions">All runs</Link>
          </Button>
        </div>
      </div>
      <Suspense fallback={<InsightsSkeleton />}>
        <InsightsBody searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
