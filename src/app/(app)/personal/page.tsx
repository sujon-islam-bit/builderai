import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkflowBoard } from "@/components/dashboard/workflow-board";
import { Skeleton } from "@/components/ui/skeleton";
import { listAgentsForUser } from "@/lib/agents/data";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Personal" };

async function PersonalAgents() {
  const user = await requireUser();
  const agents = await listAgentsForUser(user.id);
  return <WorkflowBoard agents={agents} mode="personal" />;
}

export default function PersonalPage() {
  return (
    <Suspense fallback={<Skeleton className="m-6 h-80 rounded-xl" />}>
      <PersonalAgents />
    </Suspense>
  );
}
