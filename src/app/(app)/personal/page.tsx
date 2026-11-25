import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeTabs } from "@/components/home/home-tabs";
import { WorkflowsHome } from "@/components/home/workflows-home";
import { Skeleton } from "@/components/ui/skeleton";
import { listAgentsForUser } from "@/lib/agents/data";
import { listPublishedTemplates } from "@/lib/agents/all-templates";
import { listProjects } from "@/lib/actions/projects";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Workflows" };

async function PersonalAgents() {
  const user = await requireUser();
  const [agents, templates, projects] = await Promise.all([
    listAgentsForUser(user.id, null, "workflow"),
    listPublishedTemplates(),
    listProjects(),
  ]);
  return <WorkflowsHome agents={agents} templateCount={templates.length} projects={projects} />;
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
