"use client";

import {
  ArchiveIcon,
  BotIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleIcon,
  ClockIcon,
  CodeIcon,
  CopyIcon,
  EllipsisIcon,
  FileUserIcon,
  FlagIcon,
  GitBranchIcon,
  KeyRoundIcon,
  LayersIcon,
  ListIcon,
  MergeIcon,
  MinusIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  RepeatIcon,
  RouteIcon,
  SearchIcon,
  Share2Icon,
  SparklesIcon,
  StarIcon,
  TableIcon,
  TimerIcon,
  UserCheckIcon,
  VariableIcon,
  WrenchIcon,
  XCircleIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { createAgent, duplicateAgent, setAgentArchived, setAgentFavorite, setAgentPublished } from "@/lib/actions/agents";
import { createStandaloneAgent } from "@/lib/actions/agents-studio";
import { moveAgent, type ProjectSummary } from "@/lib/actions/projects";
import type { AgentSummary } from "@/lib/agents/data";
import { formatRelative } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const KIND_ICONS: Record<string, LucideIcon> = {
  start: PlayIcon,
  agent: SparklesIcon,
  tool: WrenchIcon,
  router: RouteIcon,
  if: GitBranchIcon,
  switch: ListIcon,
  set: PencilIcon,
  code: CodeIcon,
  wait: TimerIcon,
  loop: RepeatIcon,
  datetime: ClockIcon,
  merge: MergeIcon,
  noop: MinusIcon,
  stop: XCircleIcon,
  approval: UserCheckIcon,
  end: FlagIcon,
};

type SortKey = "updated" | "oldest" | "name-asc" | "name-desc";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "updated", label: "Last updated" },
  { key: "oldest", label: "Oldest first" },
  { key: "name-asc", label: "Name A–Z" },
  { key: "name-desc", label: "Name Z–A" },
];

/** The Workflows home, mirroring n8n's: heading + counts, search, sort,
 * Create workflow split button, and workflow cards under the space's name.
 * Used for the Personal page (spaceId null) and for a project's page. */
export function WorkflowsHome({
  agents,
  templateCount,
  projects = [],
  spaceId = null,
  sectionLabel = "Personal",
  credentialsHref = "/personal/credentials",
  buildHref = "/build",
  embedded = false,
}: {
  agents: AgentSummary[];
  templateCount: number;
  projects?: ProjectSummary[];
  /** The space this list shows: null = Personal, otherwise a project id. */
  spaceId?: string | null;
  sectionLabel?: string;
  credentialsHref?: string;
  buildHref?: string;
  /** Inside the Overview: the Overview header provides the heading. */
  embedded?: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(agents);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("updated");
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState<AgentSummary | null>(null);
  const [moving, setMoving] = useState(false);

  async function onMove(dest: string | null) {
    if (!moveTarget) return;
    setMoving(true);
    const result = await moveAgent(moveTarget.id, dest);
    setMoving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`Moved “${moveTarget.name}” to ${dest === null ? "Personal" : (projects.find((p) => p.id === dest)?.name ?? "the project")}.`);
    if (dest !== spaceId) setRows((list) => list.filter((a) => a.id !== moveTarget.id));
    else patch(moveTarget.id, { projectId: dest });
    setMoveTarget(null);
  }

  const active = useMemo(() => rows.filter((a) => !a.archived), [rows]);
  const archived = useMemo(() => rows.filter((a) => a.archived), [rows]);

  function applySort(list: AgentSummary[]) {
    const copy = [...list];
    if (sort === "updated") copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (sort === "oldest") copy.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    if (sort === "name-asc") copy.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "name-desc") copy.sort((a, b) => b.name.localeCompare(a.name));
    return copy;
  }

  const visible = applySort(active.filter((a) => a.name.toLowerCase().includes(query.trim().toLowerCase())));
  const visibleArchived = applySort(archived.filter((a) => a.name.toLowerCase().includes(query.trim().toLowerCase())));

  async function onCreateWorkflow() {
    setCreating(true);
    setError(null);
    const result = await createAgent({ name: "Untitled workflow", projectId: spaceId });
    setCreating(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push(`/agents/${result.data.id}`);
  }

  function patch(id: string, changes: Partial<AgentSummary>) {
    setRows((list) => list.map((a) => (a.id === id ? { ...a, ...changes } : a)));
  }

  return (
    <div className={embedded ? "mx-auto w-full max-w-6xl px-4 pt-2 pb-8 sm:px-6" : "mx-auto w-full max-w-6xl px-4 py-8 sm:px-6"}>
      {!embedded && (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">Workflows</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {active.length} workflows · {templateCount} templates · 0 evaluations
          </p>
        </>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-xs">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search workflows…" className="pl-8" aria-label="Search workflows" />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          aria-label="Sort workflows"
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
        >
          {SORTS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
        <div className="ml-auto flex">
          <Button onClick={onCreateWorkflow} disabled={creating} className="rounded-r-none">
            <PlusIcon className="size-4" />
            {creating ? "Creating…" : "Create workflow"}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="rounded-l-none border-l border-primary-foreground/25 px-2" aria-label="More create options">
                <ChevronDownIcon className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => router.push(credentialsHref)}>
                <KeyRoundIcon className="size-4" /> Create credential
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => router.push("/dashboard/variables?new=1")}>
                <VariableIcon className="size-4" /> Create variable
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => router.push("/dashboard/datatables?new=1")}>
                <TableIcon className="size-4" /> Create data table
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={async () => {
                  const result = await createStandaloneAgent(spaceId);
                  if (!result.ok) {
                    toast.error(result.error);
                    return;
                  }
                  router.push(`/agents/${result.data.id}/studio`);
                }}
              >
                <BotIcon className="size-4" /> Create agent
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

      <h2 className="mt-8 text-sm font-medium text-muted-foreground">{sectionLabel}</h2>
      <div className="mt-3 grid gap-2">
        {visible.length === 0 ? (
          <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            {query ? "No workflows match your search." : "No workflows yet. Create your first workflow to get started."}
          </p>
        ) : (
          visible.map((agent) => <WorkflowCard key={agent.id} agent={agent} patch={patch} onMove={setMoveTarget} />)
        )}
      </div>

      {archived.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="mt-8 flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            aria-expanded={showArchived}
          >
            <ArchiveIcon className="size-4" /> Archived ({archived.length})
            <ChevronDownIcon className={cn("size-4 transition-transform", !showArchived && "-rotate-90")} />
          </button>
          {showArchived && (
            <div className="mt-3 grid gap-2">
              {visibleArchived.map((agent) => (
                <WorkflowCard key={agent.id} agent={agent} patch={patch} onMove={setMoveTarget} />
              ))}
            </div>
          )}
        </>
      )}

      <Dialog open={moveTarget !== null} onOpenChange={(open) => !open && setMoveTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Move workflow{moveTarget ? ` “${moveTarget.name}”` : ""}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1">
            <button
              type="button"
              disabled={moving || moveTarget?.projectId === null}
              onClick={() => onMove(null)}
              className="flex items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-muted disabled:opacity-50"
            >
              <FileUserIcon className="size-4 text-muted-foreground" /> Personal
              {moveTarget?.projectId === null && <CheckIcon className="ml-auto size-4" />}
            </button>
            {projects.map((project) => (
              <button
                key={project.id}
                type="button"
                disabled={moving || moveTarget?.projectId === project.id}
                onClick={() => onMove(project.id)}
                className="flex items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-muted disabled:opacity-50"
              >
                <LayersIcon className="size-4 text-muted-foreground" /> {project.name}
                {moveTarget?.projectId === project.id && <CheckIcon className="ml-auto size-4" />}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Folder: No folder (project root)</p>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function WorkflowCard({
  agent,
  patch,
  onMove,
}: {
  agent: AgentSummary;
  patch: (id: string, changes: Partial<AgentSummary>) => void;
  onMove: (agent: AgentSummary) => void;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const icons = agent.nodeKinds.slice(0, 5);
  const extra = agent.nodeKinds.length - icons.length;

  async function share() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/agents/${agent.id}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  async function toggleFavorite() {
    const next = !agent.favorite;
    patch(agent.id, { favorite: next });
    await setAgentFavorite(agent.id, next);
  }

  async function toggleArchived() {
    const next = !agent.archived;
    patch(agent.id, { archived: next });
    await setAgentArchived(agent.id, next);
  }

  async function duplicate() {
    setBusy(true);
    const result = await duplicateAgent(agent.id);
    setBusy(false);
    if (result.ok) router.refresh();
  }

  async function togglePublished() {
    const next = !agent.published;
    patch(agent.id, { published: next });
    const result = await setAgentPublished(agent.id, next);
    if (!result.ok) {
      patch(agent.id, { published: agent.published });
      toast.error(result.error);
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <Link href={`/agents/${agent.id}`} className="truncate font-medium hover:underline">
            {agent.name}
          </Link>
          {agent.favorite && <StarIcon className="size-4 shrink-0 fill-amber-400 text-amber-400" aria-label="Favorite" />}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">Updated {formatRelative(agent.updatedAt)}</p>
        <div className="mt-2 flex items-center gap-1 text-muted-foreground">
          {icons.map((kind) => {
            const Icon = KIND_ICONS[kind] ?? CircleIcon;
            return (
              <span key={kind} title={kind} className="inline-flex size-6 items-center justify-center rounded-md border bg-background">
                <Icon className="size-3.5" />
              </span>
            );
          })}
          {extra > 0 && <span className="ml-1 text-xs">{extra} more</span>}
        </div>
      </div>
      <Button variant="ghost" size="sm" onClick={share} className="shrink-0">
        {copied ? <CheckIcon className="size-4" /> : <Share2Icon className="size-4" />}
        {copied ? "Copied" : "Share"}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="shrink-0" aria-label={`More actions for ${agent.name}`} disabled={busy}>
            <EllipsisIcon className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => router.push(`/agents/${agent.id}`)}>Open</DropdownMenuItem>
          <DropdownMenuItem onSelect={share}>Share...</DropdownMenuItem>
          <DropdownMenuItem onSelect={toggleFavorite}>{agent.favorite ? "Unfavorite" : "Favorite"}</DropdownMenuItem>
          <DropdownMenuItem onSelect={duplicate}>
            <CopyIcon className="size-4" /> Duplicate
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onMove(agent)}>Move</DropdownMenuItem>
          <DropdownMenuItem onSelect={togglePublished}>{agent.published ? "Unpublish" : "Publish"}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={toggleArchived}>
            <ArchiveIcon className="size-4" /> {agent.archived ? "Unarchive" : "Archive"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
