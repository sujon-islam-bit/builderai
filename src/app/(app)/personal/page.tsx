import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeTabs } from "@/components/home/home-tabs";
import { WorkflowsHome } from "@/components/home/workflows-home";
import { Skeleton } from "@/components/ui/skeleton";
import { listAgentsForUser } from "@/lib/agents/data";
import { listPublishedTemplates } from "@/lib/agents/all-templates";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Workflows" };

async function PersonalAgents() {
  const user = await requireUser();
  const [agents, templates] = await Promise.all([listAgentsForUser(user.id), listPublishedTemplates()]);
  return <WorkflowsHome agents={agents} templateCount={templates.length} />;
}

export default function PersonalPage() {
  return (
    <>
      <HomeTabs />
      <Suspense fallback={<Skeleton className="m-6 h-80 rounded-xl" />}>
        <PersonalAgents />
      </Suspense>
    </>
  );
}
