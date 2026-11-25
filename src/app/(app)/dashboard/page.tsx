import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkflowBoard } from "@/components/dashboard/workflow-board";
import { HomeTabs } from "@/components/home/home-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { listAgentsForUser } from "@/lib/agents/data";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Overview" };

/** Session + database reads stream in behind Suspense. */
async function Agents() {
  const user = await requireUser();
  const [agents, row] = await Promise.all([
    listAgentsForUser(user.id),
    prisma.user.findUnique({ where: { id: user.id }, select: { plan: true, stripeCustomerId: true } }),
  ]);
  return (
    <WorkflowBoard
      agents={agents.filter((a) => !a.archived)}
      mode="overview"
      billing={{ plan: row?.plan === "pro" ? "pro" : "free", portal: Boolean(row?.stripeCustomerId) }}
    />
  );
}

function AgentsSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6" aria-busy="true" aria-label="Loading agents">
      <Skeleton className="h-8 w-36" />
      <Skeleton className="mt-2 h-4 w-48" />
      <Skeleton className="mt-6 h-16 w-full rounded-2xl" />
      <div className="mt-6 flex gap-6 border-b pb-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-20" />
      </div>
      <div className="mt-4 grid gap-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <>
      <HomeTabs />
      <Suspense fallback={<AgentsSkeleton />}>
        <Agents />
      </Suspense>
    </>
  );
}
