"use client";

import { ArchiveIcon, BotIcon, CopyIcon, MoreHorizontalIcon, SearchIcon, StarIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { AgentSummary } from "@/lib/agents/data";
import { deleteAgent, duplicateAgent, setAgentArchived, setAgentFavorite, setAgentPublished } from "@/lib/actions/agents";
import { createStandaloneAgent } from "@/lib/actions/agents-studio";
import { cn } from "@/lib/utils";

/**
 * The standalone-agents list (n8n's Agents Preview tab): every agent opens
 * in the Agents studio; the row menu carries Favorite / Duplicate /
 * Publish / Archive, and archived rows get Delete / Unarchive.
 */
export function AgentsList({
  agents,
  projectId = null,
  projectName = null,
}: {
  agents: AgentSummary[];
  projectId?: string | null;
  projectName?: string | null;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = q
      ? agents.filter((a) => a.name.toLowerCase().includes(q) || a.description.toLowerCase().includes(q))
      : agents;
    return {
      active: rows.filter((a) => !a.archived),
      archived: rows.filter((a) => a.archived),
    };
  }, [agents, query]);

  const create = () => {
    startTransition(async () => {
      const res = await createStandaloneAgent(projectId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      router.push(`/agents/${res.data.id}/studio`);
    });
  };

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, done?: string) => {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "Something went wrong");
      else {
        if (done) toast.success(done);
        router.refresh();
      }
    });
  };

  const row = (agent: AgentSummary) => (
    <li key={agent.id} className="flex items-center gap-3 px-4 py-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
        <BotIcon className="size-5" />
      </span>
      <Link href={`/agents/${agent.id}/studio`} className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{agent.name}</span>
          {agent.favorite && <StarIcon className="size-3.5 shrink-0 fill-amber-400 text-amber-400" />}
          {agent.published && (
            <span className="shrink-0 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              Published
            </span>
          )}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {agent.description || "No description"} · Edited {new Date(agent.updatedAt).toLocaleDateString()}
        </span>
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8 shrink-0" aria-label={`${agent.name} actions`}>
            <MoreHorizontalIcon className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => act(() => setAgentFavorite(agent.id, !agent.favorite))}>
            <StarIcon className="size-4" /> {agent.favorite ? "Unfavorite" : "Favorite"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => act(() => duplicateAgent(agent.id), "Agent duplicated")}>
            <CopyIcon className="size-4" /> Duplicate
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => act(() => setAgentPublished(agent.id, !agent.published), agent.published ? "Unpublished" : "Published")}
          >
            {agent.published ? "Unpublish" : "Publish"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {agent.archived ? (
            <>
              <DropdownMenuItem onClick={() => act(() => setAgentArchived(agent.id, false), "Agent restored")}>
                Unarchive
              </DropdownMenuItem>
              {confirmDeleteId === agent.id ? (
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={() => act(() => deleteAgent(agent.id), "Agent deleted")}
                >
                  <Trash2Icon className="size-4" /> Tap again to delete forever
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem className="text-destructive" onClick={() => setConfirmDeleteId(agent.id)}>
                  <Trash2Icon className="size-4" /> Delete
                </DropdownMenuItem>
              )}
            </>
          ) : (
            <DropdownMenuItem onClick={() => act(() => setAgentArchived(agent.id, true), "Agent archived")}>
              <ArchiveIcon className="size-4" /> Archive
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search agents…" className="pl-9" />
        </div>
        <Button onClick={create} disabled={pending} className="bg-foreground text-background hover:bg-foreground/90">
          Create agent
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        An agent is one helper with one job — give it instructions and tools, then chat with it or put it on a schedule.
        {projectName ? ` These live in ${projectName}.` : ""}
      </p>

      {agents.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed p-10 text-center">
          <BotIcon className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-medium">Create your first agent</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Agents automate tasks and answer questions using your connected tools and data.
          </p>
          <Button onClick={create} disabled={pending} className="mt-4 bg-foreground text-background hover:bg-foreground/90">
            Create agent
          </Button>
        </div>
      ) : (
        <>
          {visible.active.length > 0 ? (
            <ul className={cn("mt-6 divide-y rounded-xl border")}>{visible.active.map(row)}</ul>
          ) : (
            <p className="mt-6 text-sm text-muted-foreground">No agents match your search.</p>
          )}
          {visible.archived.length > 0 && (
            <>
              <h3 className="mt-8 mb-2 text-sm font-medium text-muted-foreground">Archived</h3>
              <ul className="divide-y rounded-xl border opacity-75">{visible.archived.map(row)}</ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
