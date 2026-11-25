import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon } from "lucide-react";
import { HomeTabs } from "@/components/home/home-tabs";
import { ExecutionsExplorer } from "@/components/runs/executions-explorer";
import { ExecutionsTable, type ExecFilters } from "@/components/runs/executions-table";
import { Skeleton } from "@/components/ui/skeleton";
import { getAgentForUser } from "@/lib/agents/data";
import { parseAgentGraph } from "@/lib/agents/schema";
import { getRun, listAgentOptions, listRuns } from "@/lib/runs/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Executions", robots: { index: false, follow: false } };

type ExecutionsSearchParams = Promise<{
  agent?: string;
  wf?: string;
  status?: string;
  page?: string;
  run?: string;
  from?: string;
  to?: string;
}>;

/** One workflow's executions: the n8n two-pane view (list + detail canvas). */
async function AgentExecutions({ agentId, runId }: { agentId: string; runId?: string }) {
  const user = await requireUser();
  const agent = await getAgentForUser(user.id, agentId);
  if (!agent) notFound();
  const [{ runs }, selected] = await Promise.all([
    listRuns(user.id, { agentId, take: 50 }),
    runId ? getRun(user.id, runId) : Promise.resolve(null),
  ]);
  const graph = parseAgentGraph(agent.graph);
  const validSelected = selected && selected.agentId === agentId ? selected : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-[52px] shrink-0 items-center gap-2 border-b px-3">
        <Link href="/personal" className="rounded-md p-1.5 hover:bg-muted" aria-label="Back to workflows">
          <ArrowLeftIcon className="size-4" />
        </Link>
        <nav className="flex items-center gap-1 text-sm">
          <Link href="/personal" className="text-muted-foreground hover:text-foreground">
            Personal
          </Link>
          <span className="text-muted-foreground">/</span>
          <span className="max-w-[38vw] truncate font-medium">{agent.name}</span>
        </nav>
        <div className="mx-auto hidden items-center rounded-full bg-muted p-0.5 md:flex" role="tablist" aria-label="Workflow views">
          <Link href={`/agents/${agent.id}`} className="rounded-full px-3.5 py-1 text-[13px] text-muted-foreground hover:text-foreground">
            Editor
          </Link>
          <span className="rounded-full bg-background px-3.5 py-1 text-[13px] font-medium shadow-sm">Executions</span>
          <span className="rounded-full px-3.5 py-1 text-[13px] text-muted-foreground/60" title="Coming in a later clone phase">
            Evaluations
          </span>
        </div>
        <span className="ml-auto md:ml-0" />
      </div>
      <ExecutionsExplorer agent={{ id: agent.id, name: agent.name }} graph={graph} runs={runs} selected={validSelected} />
    </div>
  );
}

/** All executions across workflows: the n8n global table. */
async function GlobalExecutions({ searchParams }: { searchParams: ExecutionsSearchParams }) {
  const query = await searchParams;
  const user = await requireUser();
  const filters: ExecFilters = {
    agent: query.wf,
    status: query.status,
    from: query.from,
    to: query.to,
  };
  const [{ runs, page, pages }, agents] = await Promise.all([
    listRuns(user.id, { agentId: query.wf, status: query.status, page: Number(query.page) || 1, from: query.from, to: query.to }),
    listAgentOptions(user.id),
  ]);

  return (
    <>
      <HomeTabs />
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <ExecutionsTable runs={runs} agents={agents} filters={filters} page={page} pages={pages} />
      </div>
    </>
  );
}

function ListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading runs" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <div className="grid gap-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-11 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export default async function ExecutionsPage({ searchParams }: { searchParams: ExecutionsSearchParams }) {
  const query = await searchParams;
  if (query.agent) {
    return (
      <Suspense fallback={<ListSkeleton />}>
        <AgentExecutions agentId={query.agent} runId={query.run} />
      </Suspense>
    );
  }
  return (
    <Suspense fallback={<ListSkeleton />}>
      <GlobalExecutions searchParams={searchParams} />
    </Suspense>
  );
}
