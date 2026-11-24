"use client";

import { BotIcon, FolderIcon, MoreHorizontalIcon, PlusIcon, SearchIcon, SearchXIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { NewAgentDialog } from "@/components/dashboard/new-agent-dialog";
import { RenameAgentDialog } from "@/components/dashboard/rename-agent-dialog";
import { AgentIcon } from "@/components/templates/template-icon";
import { UseTemplateButton } from "@/components/templates/use-template-button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { deleteAgent, duplicateAgent } from "@/lib/actions/agents";
import type { AgentSummary } from "@/lib/agents/data";
import { AGENT_TEMPLATES } from "@/lib/agents/templates";
import { FREE_AGENT_LIMIT } from "@/lib/billing-public";
import { formatRelative } from "@/lib/format";
import { openStripe } from "@/lib/open-stripe";
import { actionErrorMessage } from "./action-errors";

const PAGE_SIZE = 10;

type Filter = "all" | "template" | "scratch" | "tools" | "router";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All agents" },
  { value: "template", label: "From a template" },
  { value: "scratch", label: "Built from scratch" },
  { value: "tools", label: "Using tools" },
  { value: "router", label: "Multi-step (router)" },
];

function matchesFilter(agent: AgentSummary, filter: Filter) {
  switch (filter) {
    case "template":
      return Boolean(agent.templateId);
    case "scratch":
      return !agent.templateId;
    case "tools":
      return agent.toolCount > 0;
    case "router":
      return agent.hasRouter;
    default:
      return true;
  }
}

function createdLabel(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}

function CreateAgentButton() {
  return (
    <NewAgentDialog
      trigger={
        <Button className="rounded-full bg-brand text-brand-foreground hover:bg-brand/90">
          <PlusIcon /> Create agent
        </Button>
      }
    />
  );
}

/** No agents yet: offer a blank agent or one of the templates. */
function EmptyState() {
  return (
    <div className="mt-6 rounded-2xl border border-dashed p-10 text-center">
      <div className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-brand/10 text-brand">
        <BotIcon className="size-6" />
      </div>
      <h2 className="mt-4 text-lg font-semibold">Create your first agent</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        Start from a blank canvas or pick a ready-made template. You can chat with it right away.
      </p>
      <div className="mt-6 flex justify-center">
        <CreateAgentButton />
      </div>
      <div className="mx-auto mt-8 grid max-w-3xl gap-3 text-left sm:grid-cols-3">
        {AGENT_TEMPLATES.slice(0, 3).map((t) => (
          <div key={t.id} className="flex flex-col rounded-xl border bg-card p-4">
            <AgentIcon templateId={t.id} className="size-8" />
            <div className="mt-3 text-sm font-medium">{t.name}</div>
            <p className="mt-1 line-clamp-2 flex-1 text-xs text-muted-foreground">{t.description}</p>
            <UseTemplateButton templateId={t.id} variant="outline" size="sm" className="mt-3" />
          </div>
        ))}
      </div>
      <Link href="/templates" className="mt-6 inline-block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
        Browse all templates
      </Link>
    </div>
  );
}

export function WorkflowBoard({
  agents,
  mode,
  billing,
}: {
  agents: AgentSummary[];
  mode: "overview" | "personal";
  billing?: { plan: "free" | "pro"; portal: boolean };
}) {
  const router = useRouter();
  const [billingPending, setBillingPending] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<"updated" | "created" | "name">("updated");
  const [page, setPage] = useState(1);
  const [pendingDelete, setPendingDelete] = useState<AgentSummary | null>(null);
  // The dialog keeps its last agent while it animates closed, so open state is separate.
  const [renameTarget, setRenameTarget] = useState<AgentSummary | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  // Agent with a duplicate/delete in flight: its actions are disabled to avoid double clicks.
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return agents
      .filter((agent) => !q || agent.name.toLowerCase().includes(q) || agent.description.toLowerCase().includes(q))
      .filter((agent) => matchesFilter(agent, filter))
      .sort((a, b) => {
        if (sort === "name") return a.name.localeCompare(b.name);
        const key = sort === "created" ? "createdAt" : "updatedAt";
        return b[key].localeCompare(a[key]);
      });
  }, [agents, query, filter, sort]);

  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = visible.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const personal = mode === "personal";

  /** Runs a duplicate/delete action. Thrown errors (network, server) become a toast too. */
  async function runAction(agent: AgentSummary, action: "duplicate" | "delete") {
    setBusyId(agent.id);
    try {
      const result = action === "duplicate" ? await duplicateAgent(agent.id) : await deleteAgent(agent.id);
      if (!result.ok) {
        toast.error(action === "duplicate" ? "Could not duplicate" : "Could not delete", { description: result.error });
        return;
      }
      if (action === "duplicate") toast.success("Agent duplicated", { description: "A copy was added to your agents." });
      else toast.success("Agent deleted");
      router.refresh();
    } catch (error) {
      toast.error(action === "duplicate" ? "Could not duplicate" : "Could not delete", { description: actionErrorMessage(error) });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{personal ? "Personal" : "Overview"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {personal ? "Agents owned by you" : "Agents you can open"}
          </p>
        </div>
        {agents.length > 0 && <CreateAgentButton />}
      </div>

      {billing && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3">
          <div>
            <p className="text-sm font-medium">{billing.plan === "pro" ? "Enrolled on Pro" : "Free plan"}</p>
            <p className="text-sm text-muted-foreground">
              {billing.plan === "pro" ? "Unlimited agents" : `${agents.length} of ${FREE_AGENT_LIMIT} agents`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {billing.plan !== "pro" && (
              <Button className="rounded-full bg-brand text-brand-foreground hover:bg-brand/90" asChild>
                <Link href="/pricing">Upgrade to Pro</Link>
              </Button>
            )}
            {billing.portal && (
              <Button
                variant={billing.plan === "pro" ? "default" : "outline"}
                className="rounded-full"
                disabled={billingPending}
                onClick={() => {
                  setBillingPending(true);
                  void openStripe("/api/billing/portal").finally(() => setBillingPending(false));
                }}
              >
                {billingPending ? "Opening Stripe…" : "Manage billing"}
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="mt-6 flex gap-6 border-b text-sm">
        <span className="border-b-2 border-foreground pb-2 font-medium">Workflows</span>
        <Link href="/templates" className="pb-2 text-muted-foreground hover:text-foreground">
          Templates
        </Link>
        <Link href="/executions" className="pb-2 text-muted-foreground hover:text-foreground">
          Executions
        </Link>
      </div>

      {personal && (
        <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <FolderIcon className="size-4" /> Personal
        </div>
      )}

      {agents.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="relative min-w-48 flex-1 sm:max-w-xs">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                placeholder="Search"
                className="pl-8"
                aria-label="Search agents"
              />
            </div>
            <Select
              value={filter}
              onValueChange={(value) => {
                setFilter(value as Filter);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-48" aria-label="Filter agents">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FILTERS.map((f) => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={sort} onValueChange={(value) => setSort(value as typeof sort)}>
              <SelectTrigger className="w-48" aria-label="Sort agents">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="updated">Sort by last updated</SelectItem>
                <SelectItem value="created">Sort by created</SelectItem>
                <SelectItem value="name">Sort by name</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="mt-4 grid gap-2">
            {rows.length === 0 ? (
              <div className="flex flex-col items-center rounded-xl border border-dashed py-12 text-center">
                <SearchXIcon className="size-8 text-muted-foreground" />
                <p className="mt-3 font-medium">No agents match</p>
                <p className="text-sm text-muted-foreground">Try a different search or filter.</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                    setPage(1);
                  }}
                >
                  Clear filters
                </Button>
              </div>
            ) : (
              rows.map((agent) => (
                <div
                  key={agent.id}
                  className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 data-[busy=true]:opacity-60"
                  data-busy={busyId === agent.id}
                >
                  <AgentIcon templateId={agent.templateId} className="size-8 rounded-lg" />
                  <Link href={`/agents/${agent.id}`} className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{agent.name}</div>
                    {/* Relative times depend on the clock and timezone, so server and browser may differ by a minute. */}
                    <div className="mt-0.5 text-xs text-muted-foreground" suppressHydrationWarning>
                      Last updated {formatRelative(agent.updatedAt)} · Created {createdLabel(agent.createdAt)}
                      {personal && " · Personal"}
                    </div>
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${agent.name}`} disabled={busyId === agent.id}>
                        <MoreHorizontalIcon />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link href={`/agents/${agent.id}`}>Open</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => {
                          setRenameTarget(agent);
                          setRenameOpen(true);
                        }}
                      >
                        Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void runAction(agent, "duplicate")}>
                        Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setPendingDelete(agent)}>
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ))
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-3 text-sm text-muted-foreground">
            <span>Total {visible.length}</span>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={current <= 1} onClick={() => setPage((value) => value - 1)}>
                {"<"}
              </Button>
              <span className="inline-flex size-8 items-center justify-center rounded-md border text-foreground">{current}</span>
              <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={current >= pages} onClick={() => setPage((value) => value + 1)}>
                {">"}
              </Button>
            </div>
            <span>{PAGE_SIZE}/page</span>
          </div>
        </>
      )}

      {renameTarget && (
        <RenameAgentDialog agent={renameTarget} open={renameOpen} onOpenChange={setRenameOpen} />
      )}
      <AlertDialog open={pendingDelete !== null} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this agent?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete ? `"${pendingDelete.name}" and its chats will be removed. This cannot be undone.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (pendingDelete) void runAction(pendingDelete, "delete");
                setPendingDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
