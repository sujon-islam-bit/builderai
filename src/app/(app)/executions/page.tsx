import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeftIcon, ChevronRightIcon, HistoryIcon } from "lucide-react";
import { ExecutionsFilters } from "@/components/runs/executions-filters";
import { HomeTabs } from "@/components/home/home-tabs";
import { RunStatusBadge, triggerLabel } from "@/components/runs/run-status";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDuration, formatRelative, formatTokens } from "@/lib/format";
import { listAgentOptions, listRuns } from "@/lib/runs/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Executions", robots: { index: false, follow: false } };

type ExecutionsSearchParams = Promise<{ agent?: string; status?: string; page?: string }>;

function pageHref(query: { agent?: string; status?: string }, page: number) {
  const params = new URLSearchParams();
  if (query.agent) params.set("agent", query.agent);
  if (query.status) params.set("status", query.status);
  if (page > 1) params.set("page", String(page));
  const text = params.toString();
  return text ? `/executions?${text}` : "/executions";
}

/** The run list streams in behind Suspense: it reads the session and the database. */
async function ExecutionsList({ searchParams }: { searchParams: ExecutionsSearchParams }) {
  const query = await searchParams;
  const user = await requireUser();
  const [{ runs, total, page, pages }, agents] = await Promise.all([
    listRuns(user.id, { agentId: query.agent, status: query.status, page: Number(query.page) || 1 }),
    listAgentOptions(user.id),
  ]);
  const filtered = Boolean(query.agent || query.status);

  return (
    <>
      <div className="mt-6">
        <ExecutionsFilters agents={agents} />
      </div>

      {runs.length === 0 ? (
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed px-6 py-16 text-center">
          <span className="inline-flex size-11 items-center justify-center rounded-xl bg-muted">
            <HistoryIcon className="size-5 text-muted-foreground" />
          </span>
          <p className="mt-4 font-medium">{filtered ? "No runs match these filters" : "No runs yet"}</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {filtered
              ? "Try another agent or status."
              : "Every time an agent answers, in the builder's test chat or on the Assistant, the run shows up here with each step it took."}
          </p>
          <Button className="mt-5" variant="outline" asChild>
            <Link href={filtered ? "/executions" : "/assistant"}>{filtered ? "Clear filters" : "Ask the Assistant"}</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Agent</th>
                  <th className="px-4 py-2.5 font-medium">Message</th>
                  <th className="px-4 py-2.5 font-medium">Started</th>
                  <th className="px-4 py-2.5 text-right font-medium">Run time</th>
                  <th className="px-4 py-2.5 text-right font-medium">Tokens</th>
                  <th className="px-4 py-2.5 font-medium">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {runs.map((run) => (
                  <tr key={run.id} className="group relative hover:bg-muted/40">
                    <td className="px-4 py-3">
                      {/* The whole row opens the run: the link's ::after covers the row. */}
                      <Link href={`/executions/${run.id}`} className="after:absolute after:inset-0" aria-label={`Open run of ${run.agentName}`}>
                        <RunStatusBadge status={run.status} />
                      </Link>
                    </td>
                    <td className="max-w-40 truncate px-4 py-3 font-medium">{run.agentName}</td>
                    <td className="max-w-72 truncate px-4 py-3 text-muted-foreground">{run.input}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground" title={new Date(run.startedAt).toUTCString()} suppressHydrationWarning>
                      {formatRelative(run.startedAt)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{run.durationMs === null ? "—" : formatDuration(run.durationMs)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatTokens(run.tokens)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{triggerLabel(run.trigger)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex items-center justify-end gap-3 text-sm text-muted-foreground">
            <span>
              {total.toLocaleString("en-US")} {total === 1 ? "run" : "runs"} · page {page} of {pages}
            </span>
            <Button variant="outline" size="icon-sm" asChild={page > 1} disabled={page <= 1} aria-label="Previous page">
              {page > 1 ? (
                <Link href={pageHref(query, page - 1)}>
                  <ChevronLeftIcon />
                </Link>
              ) : (
                <ChevronLeftIcon />
              )}
            </Button>
            <Button variant="outline" size="icon-sm" asChild={page < pages} disabled={page >= pages} aria-label="Next page">
              {page < pages ? (
                <Link href={pageHref(query, page + 1)}>
                  <ChevronRightIcon />
                </Link>
              ) : (
                <ChevronRightIcon />
              )}
            </Button>
          </div>
        </>
      )}
    </>
  );
}

function ListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading runs">
      <div className="mt-6 flex gap-2">
        <Skeleton className="h-9 w-52" />
        <Skeleton className="h-9 w-40" />
      </div>
      <div className="mt-4 grid gap-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-11 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export default function ExecutionsPage({ searchParams }: { searchParams: ExecutionsSearchParams }) {
  return (
    <>
      <HomeTabs />
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Executions</h1>
          <p className="mt-1 text-sm text-muted-foreground">Every run of your agents, with each step it took.</p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/insights">View insights</Link>
        </Button>
      </div>
      <Suspense fallback={<ListSkeleton />}>
        <ExecutionsList searchParams={searchParams} />
      </Suspense>
      </div>
    </>
  );
}
