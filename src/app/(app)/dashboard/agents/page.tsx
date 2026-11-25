import type { Metadata } from "next";
import { Suspense } from "react";
import { AgentsList } from "@/components/agents/agents-list";
import { OverviewHeader } from "@/components/home/overview-header";
import { Skeleton } from "@/components/ui/skeleton";
import { listAgentsForUser } from "@/lib/agents/data";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Agents" };

/**
 * The Agents tab of the Overview (n8n's Agents Preview): the user's
 * standalone agents, each opening in the Agents studio.
 */
export default function AgentsPage() {
  return (
    <>
      <Suspense fallback={<Skeleton className="m-6 h-40 rounded-xl" />}>
        <OverviewHeader active="agents" />
      </Suspense>
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
          <AgentsSection />
        </Suspense>
      </div>
    </>
  );
}

async function AgentsSection() {
  const user = await requireUser();
  const agents = await listAgentsForUser(user.id, undefined, "agent");
  return <AgentsList agents={agents} />;
}
