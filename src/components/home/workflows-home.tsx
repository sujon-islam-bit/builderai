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
  FlagIcon,
  GitBranchIcon,
  KeyRoundIcon,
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
import { createAgent, duplicateAgent, setAgentArchived, setAgentFavorite } from "@/lib/actions/agents";
import type { AgentSummary } from "@/lib/agents/data";
import { formatRelative } from "@/lib/format";
import { Button } from "@/components/ui/button";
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
 * Create workflow split button, and workflow cards under "Personal". */
export function WorkflowsHome({ agents, templateCount }: { agents: AgentSummary[]; templateCount: number }) {
  const router = useRouter();
  const [rows, setRows] = useState(agents);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("updated");
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    const result = await createAgent({ name: "Untitled workflow" });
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
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Workflows</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {active.length} workflows · {templateCount} templates · 0 evaluations
      </p>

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
              <DropdownMenuItem onSelect={() => router.push("/personal/credentials")}>
                <KeyRoundIcon className="size-4" /> Create credential
              </DropdownMenuItem>
              <DropdownMenuItem disabled>
                <VariableIcon className="size-4" /> Create variable
                <span className="ml-auto rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase">Soon</span>
              </DropdownMenuItem>
              <DropdownMenuItem disabled>
                <TableIcon className="size-4" /> Create data table
                <span className="ml-auto rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase">Soon</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => router.push("/build")}>
                <BotIcon className="size-4" /> Create agent
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

      <h2 className="mt-8 text-sm font-medium text-muted-foreground">Personal</h2>
      <div className="mt-3 grid gap-2">
        {visible.length === 0 ? (
          <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            {query ? "No workflows match your search." : "No workflows yet. Create your first workflow to get started."}
          </p>
        ) : (
          visible.map((agent) => <WorkflowCard key={agent.id} agent={agent} patch={patch} />)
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
                <WorkflowCard key={agent.id} agent={agent} patch={patch} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function WorkflowCard({ agent, patch }: { agent: AgentSummary; patch: (id: string, changes: Partial<AgentSummary>) => void }) {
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
          <DropdownMenuItem disabled>
            Move
            <span className="ml-auto rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase">Soon</span>
          </DropdownMenuItem>
          <DropdownMenuItem disabled>
            Publish
            <span className="ml-auto rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase">Soon</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={toggleArchived}>
            <ArchiveIcon className="size-4" /> {agent.archived ? "Unarchive" : "Archive"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
