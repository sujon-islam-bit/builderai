import type { Metadata } from "next";
import { CheckCircle2Icon, LayersIcon, XCircleIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CredentialsScreen } from "@/components/credentials/credentials-screen";
import { DataTablesScreen } from "@/components/home/data-tables-screen";
import { VariablesScreen } from "@/components/home/variables-screen";
import { WorkflowsHome } from "@/components/home/workflows-home";
import { ProjectSettings } from "@/components/projects/project-settings";
import { Skeleton } from "@/components/ui/skeleton";
import { googleConnectReady, listCredentials } from "@/lib/actions/credentials";
import { listDataTables } from "@/lib/actions/data-tables";
import { listVariables } from "@/lib/actions/variables";
import { getProject, listProjects } from "@/lib/actions/projects";
import { AgentsList } from "@/components/agents/agents-list";
import { listAgentsForUser } from "@/lib/agents/data";
import { listPublishedTemplates } from "@/lib/agents/all-templates";
import { listRuns } from "@/lib/runs/queries";
import { formatExecDate } from "@/components/runs/exec-format";
import { formatDuration } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Project" };

const TABS = [
  { key: "workflows", label: "Workflows" },
  { key: "agents", label: "Agents" },
  { key: "credentials", label: "Credentials" },
  { key: "executions", label: "Executions" },
  { key: "variables", label: "Variables" },
  { key: "datatables", label: "Data tables" },
  { key: "settings", label: "Project settings" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

async function WorkflowsTab({ projectId }: { projectId: string }) {
  const user = await requireUser();
  const [agents, templates, projects] = await Promise.all([
    listAgentsForUser(user.id, projectId, "workflow"),
    listPublishedTemplates(),
    listProjects(),
  ]);
  const project = projects.find((p) => p.id === projectId);
  return (
    <WorkflowsHome
      agents={agents}
      templateCount={templates.length}
      projects={projects}
      spaceId={projectId}
      sectionLabel={project?.name ?? "Project"}
      credentialsHref={`/projects/${projectId}?tab=credentials&create=1`}
      buildHref={`/build?space=${projectId}`}
    />
  );
}

async function CredentialsTab({
  projectId,
  flag,
  openCreate,
}: {
  projectId: string;
  flag: string | null;
  openCreate: boolean;
}) {
  const user = await requireUser();
  const [credentials, ready] = await Promise.all([listCredentials(projectId), googleConnectReady()]);
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <CredentialsScreen
        credentials={credentials}
        googleReady={ready}
        userName={user.name}
        userEmail={user.email}
        flag={flag}
        openCreate={openCreate}
        projectId={projectId}
        embedded
        createWorkflowHref={`/projects/${projectId}`}
        buildHref={`/build?space=${projectId}`}
      />
    </div>
  );
}

async function VariablesTab({ projectId }: { projectId: string }) {
  const [variables, projects] = await Promise.all([listVariables(), listProjects()]);
  const project = projects.find((p) => p.id === projectId);
  const own = variables.filter((v) => v.scope === "project" && v.projectId === projectId);
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <VariablesScreen
        variables={own}
        projects={projects}
        fixedProject={project ? { id: project.id, name: project.name } : undefined}
      />
    </div>
  );
}

async function DataTablesTab({ projectId }: { projectId: string }) {
  const [tables, projects] = await Promise.all([listDataTables(), listProjects()]);
  const own = tables.filter((t) => t.projectId === projectId);
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <DataTablesScreen tables={own} projects={projects} fixedProjectId={projectId} />
    </div>
  );
}

async function AgentsTab({ projectId, projectName }: { projectId: string; projectName: string }) {
  const user = await requireUser();
  const agents = await listAgentsForUser(user.id, projectId, "agent");
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <AgentsList agents={agents} projectId={projectId} projectName={projectName} />
    </div>
  );
}

async function ExecutionsTab({ projectId }: { projectId: string }) {
  const user = await requireUser();
  const agents = await listAgentsForUser(user.id, projectId);
  const { runs } = await listRuns(user.id, { agentIds: agents.map((a) => a.id), take: 50 });
  if (runs.length === 0) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-16 text-center sm:px-6">
        <p className="font-medium">No executions yet</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          Each run of a workflow is called an execution, and you will see them listed here.
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <ul className="divide-y rounded-xl border">
        {runs.map((run) => (
          <li key={run.id}>
            <Link href={`/executions/${run.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
              {run.status === "success" ? (
                <CheckCircle2Icon className="size-4 shrink-0 text-emerald-600" />
              ) : (
                <XCircleIcon className="size-4 shrink-0 text-destructive" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{run.agentName}</span>
                <span className="block text-xs text-muted-foreground">{formatExecDate(run.startedAt)}</span>
              </span>
              <span className="text-xs text-muted-foreground">
                {run.status}
                {run.durationMs !== null ? ` · ${formatDuration(run.durationMs)}` : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; create?: string; connected?: string; error?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const project = await getProject(id);
  if (!project) notFound();
  const user = await requireUser();

  const requested = (query.tab ?? "workflows") as TabKey;
  const tab: TabKey = TABS.some((t) => t.key === requested && !("soon" in t && t.soon)) ? requested : "workflows";
  const flag = query.connected ? "connected" : query.error ? "error" : null;

  return (
    <div>
      <div className="mx-auto w-full max-w-6xl px-4 pt-8 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg border bg-muted">
            <LayersIcon className="size-5 text-muted-foreground" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{project.name}</h1>
            {project.description && <p className="truncate text-sm text-muted-foreground">{project.description}</p>}
          </div>
        </div>
        <div className="mt-5 flex gap-5 overflow-x-auto border-b text-sm whitespace-nowrap">
          {TABS.map((t) =>
            "soon" in t && t.soon ? (
              <span key={t.key} className="pb-2 text-muted-foreground/60">
                {t.label} — soon
              </span>
            ) : (
              <Link
                key={t.key}
                href={`/projects/${id}?tab=${t.key}`}
                className={cn(
                  "pb-2",
                  tab === t.key
                    ? "border-b-2 border-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </Link>
            ),
          )}
        </div>
      </div>

      <Suspense fallback={<Skeleton className="m-6 h-80 rounded-xl" />}>
        {tab === "workflows" && <WorkflowsTab projectId={id} />}
        {tab === "agents" && <AgentsTab projectId={id} projectName={project.name} />}
        {tab === "credentials" && <CredentialsTab projectId={id} flag={flag} openCreate={query.create === "1"} />}
        {tab === "variables" && <VariablesTab projectId={id} />}
        {tab === "datatables" && <DataTablesTab projectId={id} />}
        {tab === "executions" && <ExecutionsTab projectId={id} />}
        {tab === "settings" && (
          <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
            <ProjectSettings project={project} userName={user.name} userEmail={user.email} />
          </div>
        )}
      </Suspense>
    </div>
  );
}
