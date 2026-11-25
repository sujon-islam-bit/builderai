"use client";

import {
  ArchiveIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  CircleIcon,
  DownloadIcon,
  FileTextIcon,
  MoreHorizontalIcon,
  StarIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ChatPanel } from "@/components/chat/chat-panel";
import { useAgentChat } from "@/components/chat/use-agent-chat";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { saveAgentGraph, setAgentArchived, setAgentFavorite, setAgentPublished } from "@/lib/actions/agents";
import {
  addAgentKnowledge,
  deleteAgentKnowledge,
  getStudioAgent,
  listAgentSessions,
  updateStudioConfig,
  type StudioAgent,
} from "@/lib/actions/agents-studio";
import { createTrigger, deleteTrigger, setTriggerEnabled } from "@/lib/actions/triggers";
import { CLAUDE_MODELS } from "@/lib/agents/models";
import type { AgentGraph } from "@/lib/agents/schema";
import { TOOL_CATALOG } from "@/lib/tools/catalog";
import { cn } from "@/lib/utils";
import { StudioChat } from "./studio-chat";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SOON = (
  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase">Soon</span>
);

function PlainNote({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

/**
 * The Agents studio (n8n's standalone Agents builder, our engine): left =
 * build/test chat, right = Build | Knowledge | Sessions | Settings tabs.
 * Everything shown works: instructions/model/tools write the agent's graph,
 * schedules are real triggers, knowledge files are fed to the agent at run
 * time, and Test chats with the real agent.
 */
export function AgentStudio({ initial, graph }: { initial: StudioAgent; graph: AgentGraph }) {
  const router = useRouter();
  const [studio, setStudio] = useState(initial);
  const [mode, setMode] = useState<"build" | "test">("build");
  const [pending, startTransition] = useTransition();

  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [instructions, setInstructions] = useState(initial.instructions);
  const [model, setModel] = useState(initial.model || CLAUDE_MODELS[0].id);
  const [toolIds, setToolIds] = useState<string[]>(initial.toolIds);
  const [maxIterations, setMaxIterations] = useState(initial.maxIterations);

  const graphRef = useRef(graph);
  graphRef.current = graph;
  const testChat = useAgentChat({ agentId: initial.id, getGraph: () => graphRef.current, source: "assistant" });
  const toolIdForName = useCallback(
    (toolName: string) => {
      const entry = TOOL_CATALOG.find((t) => t.defaultName === toolName);
      return entry?.label ?? toolName;
    },
    [],
  );

  const refresh = useCallback(() => {
    void getStudioAgent(initial.id).then((res) => {
      if (res.ok) {
        setStudio(res.data);
        setName(res.data.name);
        setDescription(res.data.description);
        setInstructions(res.data.instructions);
        setModel(res.data.model || CLAUDE_MODELS[0].id);
        setToolIds(res.data.toolIds);
        setMaxIterations(res.data.maxIterations);
      }
    });
    router.refresh();
  }, [initial.id, router]);

  const dirty =
    name !== studio.name ||
    description !== studio.description ||
    instructions !== studio.instructions ||
    model !== (studio.model || CLAUDE_MODELS[0].id) ||
    maxIterations !== studio.maxIterations ||
    [...toolIds].sort().join(",") !== [...studio.toolIds].sort().join(",");

  const save = () => {
    startTransition(async () => {
      const res = await updateStudioConfig(initial.id, { name, description, instructions, model, toolIds, maxIterations });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success("Agent saved");
        refresh();
      }
    });
  };

  const setupSteps = [
    { label: "Choose a model", done: true },
    { label: "Add instructions", done: instructions.trim().length >= 20 },
    { label: "Add tools", done: toolIds.length > 0 },
    { label: "Test agent", done: studio.sessionCount > 0 },
  ];
  const setupDone = setupSteps.filter((s) => s.done).length;

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(graphRef.current, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${studio.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "agent"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importFile = (file: File) => {
    void file.text().then((text) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        toast.error("That file is not valid JSON.");
        return;
      }
      startTransition(async () => {
        const res = await saveAgentGraph(initial.id, parsed);
        if (!res.ok) toast.error(res.error);
        else {
          toast.success("Workflow imported into this agent");
          refresh();
        }
      });
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Header */}
      <header className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
        <nav className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
          <Link href={studio.projectId ? `/projects/${studio.projectId}?tab=agents` : "/dashboard/agents"} className="hover:text-foreground">
            {studio.projectName ?? "Personal"}
          </Link>
          <span>/</span>
          <span className="truncate font-medium text-foreground">{studio.name}</span>
          {studio.archived && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">Archived</span>}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2">
                <span
                  className="grid size-5 place-items-center rounded-full text-[10px] font-semibold text-white"
                  style={{ background: `conic-gradient(#d23b72 ${setupDone * 90}deg, #e5e5e5 0deg)` }}
                >
                  <span className="grid size-3.5 place-items-center rounded-full bg-background text-foreground">{setupDone}</span>
                </span>
                Finish setup
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64">
              <p className="text-sm font-medium">Finish setup</p>
              <ul className="mt-2 space-y-1.5">
                {setupSteps.map((s) => (
                  <li key={s.label} className="flex items-center gap-2 text-sm">
                    {s.done ? (
                      <CheckCircle2Icon className="size-4 text-emerald-600" />
                    ) : (
                      <CircleIcon className="size-4 text-muted-foreground" />
                    )}
                    <span className={s.done ? "text-muted-foreground line-through" : ""}>{s.label}</span>
                  </li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>

          <div className="flex">
            <Button
              size="sm"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await setAgentPublished(initial.id, !studio.published);
                  if (!res.ok) toast.error(res.error);
                  else refresh();
                })
              }
              className="rounded-r-none bg-foreground text-background hover:bg-foreground/90"
            >
              {studio.published ? "Published" : "Publish"}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="rounded-l-none border-l border-background/30 bg-foreground px-1.5 text-background hover:bg-foreground/90" aria-label="Publish options">
                  <ChevronDownIcon className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => startTransition(async () => { await setAgentPublished(initial.id, true); refresh(); })}>
                  Publish
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => startTransition(async () => { await setAgentPublished(initial.id, false); refresh(); })}>
                  Unpublish
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={`/agents/${initial.id}/history`}>View timeline</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-8" aria-label="More actions">
                <MoreHorizontalIcon className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => document.getElementById("studio-description")?.focus()}>
                Edit description
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  startTransition(async () => {
                    await setAgentFavorite(initial.id, !studio.favorite);
                    refresh();
                  })
                }
              >
                <StarIcon className="size-4" /> {studio.favorite ? "Unfavorite" : "Favorite"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={exportJson}>
                <DownloadIcon className="size-4" /> Export JSON
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <label className="cursor-pointer">
                  <UploadIcon className="size-4" /> Import JSON
                  <input
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) importFile(f);
                      e.target.value = "";
                    }}
                  />
                </label>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/agents/${initial.id}/history`}>Version history</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/agents/${initial.id}`}>Open in workflow editor</Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() =>
                  startTransition(async () => {
                    await setAgentArchived(initial.id, true);
                    router.push(studio.projectId ? `/projects/${studio.projectId}?tab=agents` : "/dashboard/agents");
                  })
                }
              >
                <ArchiveIcon className="size-4" /> Archive
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[380px_1fr]">
        {/* Left: chat panel */}
        <section className="flex min-h-[420px] flex-col border-b lg:min-h-0 lg:border-r lg:border-b-0">
          <div className="flex items-center gap-2 border-b px-4 py-2">
            <div className="flex rounded-full bg-muted p-0.5 text-sm">
              {(["build", "test"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={cn("rounded-full px-3 py-1 capitalize", mode === m ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}
                >
                  {m}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">{mode === "build" ? "Chat that builds this agent" : "Chat with the agent itself"}</span>
          </div>
          {mode === "build" ? (
            <StudioChat agentId={initial.id} agentName={studio.name} onAgentChanged={refresh} />
          ) : (
            <div className="min-h-0 flex-1">
              <ChatPanel agentId={initial.id} chat={testChat} toolIdForName={toolIdForName} welcomeMessage={`Say hello — this is a live test of ${studio.name}.`} blockingError={null} />
            </div>
          )}
        </section>

        {/* Right: configuration tabs */}
        <section className="min-w-0 p-4 sm:p-6">
          <Tabs defaultValue="build">
            <TabsList>
              <TabsTrigger value="build">Build</TabsTrigger>
              <TabsTrigger value="knowledge">Knowledge</TabsTrigger>
              <TabsTrigger value="sessions">Sessions</TabsTrigger>
              <TabsTrigger value="settings">Settings</TabsTrigger>
            </TabsList>

            <TabsContent value="build" className="mt-5 space-y-8">
              <div>
                <label className="text-sm font-medium">Name</label>
                <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5" placeholder="e.g. Morning news brief" />
                <label className="mt-4 block text-sm font-medium">Description</label>
                <Input
                  id="studio-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1.5"
                  placeholder="What this agent is for, in one line"
                />
              </div>

              <div>
                <h3 className="text-sm font-semibold">Model & instructions</h3>
                <PlainNote>The model answers, and the instructions tell it how to do its job.</PlainNote>
                <label className="mt-3 block text-sm font-medium">Model *</label>
                <Select value={model} onValueChange={setModel}>
                  <SelectTrigger className="mt-1.5 w-full sm:w-80">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CLAUDE_MODELS.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <PlainNote>A sensible default has been chosen for you — change it only if you need to.</PlainNote>
                <label className="mt-4 block text-sm font-medium">Instructions *</label>
                <Textarea
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  rows={7}
                  className="mt-1.5"
                  placeholder="e.g. Every morning, gather today's top 5 headlines. For each one write a one-sentence summary and add the source link."
                />
              </div>

              <div>
                <h3 className="text-sm font-semibold">Tools</h3>
                <PlainNote>Tools are extra powers: with them the agent can search the web, do maths, check the weather and more.</PlainNote>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {TOOL_CATALOG.map((tool) => (
                    <label key={tool.id} className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 hover:bg-muted/40">
                      <input
                        type="checkbox"
                        checked={toolIds.includes(tool.id)}
                        onChange={(e) =>
                          setToolIds((prev) => (e.target.checked ? [...prev, tool.id] : prev.filter((id) => id !== tool.id)))
                        }
                        className="mt-1 size-4 shrink-0 accent-[#d23b72]"
                      />
                      <span>
                        <span className="block text-sm font-medium">{tool.label}</span>
                        <span className="block text-xs text-muted-foreground">{tool.summary}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <PlainNote>Session memory is always on: the agent remembers this conversation as you chat.</PlainNote>
              </div>

              <Schedules studio={studio} refresh={refresh} />

              <div className="sticky bottom-0 flex items-center gap-3 border-t bg-background py-3">
                <Button onClick={save} disabled={!dirty || pending}>
                  {pending ? "Saving…" : "Save changes"}
                </Button>
                {dirty && <span className="text-xs text-muted-foreground">You have unsaved changes.</span>}
              </div>
            </TabsContent>

            <TabsContent value="knowledge" className="mt-5">
              <KnowledgeTab studio={studio} refresh={refresh} />
            </TabsContent>

            <TabsContent value="sessions" className="mt-5">
              <SessionsTab agentId={initial.id} />
            </TabsContent>

            <TabsContent value="settings" className="mt-5 space-y-6">
              <div>
                <h3 className="text-sm font-semibold">Usage and limits</h3>
                <div className="mt-3 space-y-3">
                  <div className="flex items-center justify-between rounded-xl border p-3">
                    <span className="text-sm">Monthly budget</span>
                    <span className="flex items-center gap-2 text-sm text-muted-foreground">Not set {SOON}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border p-3">
                    <span className="text-sm">Cost cap per session</span>
                    <span className="flex items-center gap-2 text-sm text-muted-foreground">Not set {SOON}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
                    <span>
                      <span className="block text-sm">Max iterations</span>
                      <span className="block text-xs text-muted-foreground">How many steps the agent may take in one run.</span>
                    </span>
                    <Input
                      type="number"
                      min={5}
                      max={150}
                      value={maxIterations}
                      onChange={(e) => setMaxIterations(Number(e.target.value))}
                      className="w-24"
                    />
                  </div>
                </div>
                <Button className="mt-4" onClick={save} disabled={!dirty || pending}>
                  {pending ? "Saving…" : "Save settings"}
                </Button>
              </div>
              <div>
                <h3 className="text-sm font-semibold">Advanced</h3>
                <div className="mt-3 space-y-3">
                  <div className="flex items-center justify-between rounded-xl border p-3">
                    <span className="text-sm">Cross-session memory</span>
                    {SOON}
                  </div>
                  <div className="flex items-center justify-between rounded-xl border p-3">
                    <span className="text-sm">Reasoning</span>
                    <span className="text-sm text-muted-foreground">Set by the model's effort level in the workflow editor</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border p-3">
                    <span className="text-sm">Prompt caching</span>
                    <span className="text-sm text-muted-foreground">On</span>
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </section>
      </div>
    </div>
  );
}

function Schedules({ studio, refresh }: { studio: StudioAgent; refresh: () => void }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [time, setTime] = useState("09:00");
  const [days, setDays] = useState<number[]>([]);

  const add = () => {
    if (!message.trim()) {
      toast.error("Write the message the agent runs with.");
      return;
    }
    startTransition(async () => {
      const res = await createTrigger({
        agentId: studio.id,
        input: message.trim(),
        timeOfDay: time,
        daysOfWeek: days,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setMessage("");
        refresh();
      }
    });
  };

  return (
    <div>
      <h3 className="text-sm font-semibold">Schedules</h3>
      <PlainNote>On a schedule, the agent runs by itself with the message you set — like an alarm that also does the work.</PlainNote>
      {studio.schedules.length > 0 && (
        <ul className="mt-3 space-y-2">
          {studio.schedules.map((s) => (
            <li key={s.id} className="flex items-center gap-3 rounded-xl border p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{s.input}</p>
                <p className="text-xs text-muted-foreground">
                  {s.timeOfDay} · {s.daysOfWeek.length === 0 ? "Every day" : s.daysOfWeek.map((d) => DAY_LABELS[d]).join(", ")}
                </p>
              </div>
              <Switch
                checked={s.enabled}
                onCheckedChange={(enabled) =>
                  startTransition(async () => {
                    await setTriggerEnabled(s.id, enabled);
                    refresh();
                  })
                }
                aria-label="Turn schedule on or off"
              />
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Delete schedule"
                onClick={() =>
                  startTransition(async () => {
                    await deleteTrigger(s.id);
                    refresh();
                  })
                }
              >
                <Trash2Icon className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 rounded-xl border border-dashed p-3">
        <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={2} placeholder="Message the agent runs with, e.g. Write today's news brief" />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-32" />
          <div className="flex gap-1">
            {DAY_LABELS.map((label, day) => (
              <button
                key={label}
                onClick={() => setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]))}
                className={cn(
                  "rounded-full border px-2 py-1 text-xs",
                  days.includes(day) ? "bg-foreground text-background" : "text-muted-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <Button size="sm" onClick={add} disabled={pending}>
            Add schedule
          </Button>
        </div>
        <PlainNote>No days picked means every day. Schedules run only while the agent is published.</PlainNote>
      </div>
    </div>
  );
}

function KnowledgeTab({ studio, refresh }: { studio: StudioAgent; refresh: () => void }) {
  const [pending, startTransition] = useTransition();
  const onFile = (file: File) => {
    if (file.size > 200_000) {
      toast.error("That file is too big — keep knowledge files under 200 KB of text.");
      return;
    }
    void file.text().then((content) => {
      if (!content.trim()) {
        toast.error("No readable text found in that file.");
        return;
      }
      startTransition(async () => {
        const res = await addAgentKnowledge(studio.id, { name: file.name, content });
        if (!res.ok) toast.error(res.error);
        else {
          toast.success("Knowledge added");
          refresh();
        }
      });
    });
  };
  return (
    <div>
      <h3 className="text-sm font-semibold">Knowledge base</h3>
      <PlainNote>Files your agent can read when it answers — price lists, notes, guides. Text files (.txt, .md, .csv) work today.</PlainNote>
      {studio.knowledge.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {studio.knowledge.map((k) => (
            <li key={k.id} className="flex items-center gap-3 rounded-xl border p-3">
              <FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{k.name}</span>
                <span className="block text-xs text-muted-foreground">{k.chars.toLocaleString()} characters</span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={`Remove ${k.name}`}
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    await deleteAgentKnowledge(studio.id, k.id);
                    refresh();
                  })
                }
              >
                <Trash2Icon className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">No knowledge files yet.</p>
      )}
      <label className="mt-4 inline-block">
        <span className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted/50">
          <UploadIcon className="size-4" /> Upload a file
        </span>
        <input
          type="file"
          accept=".txt,.md,.csv,text/plain,text/markdown,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFile(f);
            e.target.value = "";
          }}
        />
      </label>
    </div>
  );
}

function SessionsTab({ agentId }: { agentId: string }) {
  const [sessions, setSessions] = useState<{ id: string; title: string; updatedAt: string; messageCount: number }[] | null>(null);
  useEffect(() => {
    void listAgentSessions(agentId).then(setSessions);
  }, [agentId]);
  if (sessions === null) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (sessions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-8 text-center">
        <p className="font-medium">No agent sessions</p>
        <p className="mt-1 text-sm text-muted-foreground">Sessions will appear here after you preview your agent.</p>
      </div>
    );
  }
  return (
    <ul className="divide-y rounded-xl border">
      {sessions.map((s) => (
        <li key={s.id}>
          <Link href={`/agents/${agentId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{s.title}</span>
              <span className="block text-xs text-muted-foreground">
                {s.messageCount} messages · {new Date(s.updatedAt).toLocaleString()}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
