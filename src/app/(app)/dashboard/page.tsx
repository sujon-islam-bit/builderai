import type { Metadata } from "next";
import { Suspense } from "react";
import { OverviewHeader } from "@/components/home/overview-header";
import { WorkflowsHome } from "@/components/home/workflows-home";
import { Skeleton } from "@/components/ui/skeleton";
import { listAgentsForUser } from "@/lib/agents/data";
import { listPublishedTemplates } from "@/lib/agents/all-templates";
import { listProjects } from "@/lib/actions/projects";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Overview" };

/**
 * The Overview (n8n's Home): heading, the stats strip and six tabs, with
 * the Workflows tab active — every workflow the user has access to,
 * across Personal and all projects.
 */
async function WorkflowsData() {
  const user = await requireUser();
  const [agents, templates, projects] = await Promise.all([
    listAgentsForUser(user.id, undefined, "workflow"),
    listPublishedTemplates(),
    listProjects(),
  ]);
  return (
    <WorkflowsHome
      agents={agents}
      templateCount={templates.length}
      projects={projects}
      sectionLabel="All workflows"
      credentialsHref="/dashboard/credentials"
      embedded
    />
  );
}

export default function DashboardPage() {
  return (
    <>
      <Suspense fallback={<Skeleton className="m-6 h-40 rounded-xl" />}>
        <OverviewHeader active="workflows" />
      </Suspense>
      <Suspense fallback={<Skeleton className="m-6 h-80 rounded-xl" />}>
        <WorkflowsData />
      </Suspense>
    </>
  );
}
