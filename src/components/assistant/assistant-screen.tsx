"use client";

import {
  ArrowUpIcon,
  AudioLinesIcon,
  BotIcon,
  CalendarClockIcon,
  ExternalLinkIcon,
  FileTextIcon,
  HeadsetIcon,
  Loader2Icon,
  PlusIcon,
  SparklesIcon,
  SquareIcon,
  TargetIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { WorkflowPreview } from "@/components/assistant/workflow-preview";
import { LineCue } from "@/components/line-cue";
import { ChatMessage } from "@/components/chat/chat-message";
import { useAgentChat } from "@/components/chat/use-agent-chat";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { AgentGraph } from "@/lib/agents/schema";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const STARTERS = [
  { icon: TargetIcon, label: "Score my leads", text: "Score new leads and tell me which ones to follow up on first." },
  { icon: FileTextIcon, label: "Process invoices", text: "Walk me through processing invoices: what to pull out, where to file them, and what to flag." },
  { icon: CalendarClockIcon, label: "Schedule social posts", text: "Draft a week of social posts and a simple schedule." },
  { icon: HeadsetIcon, label: "Support agent", text: "Act as a support agent. Answer the question, and say when a person should take over." },
] as const;

const MORE = [
  { label: "Research a topic", text: "Research this topic and give me a short brief with the sources you used." },
  { label: "Check the weather", text: "What is the weather like today, and should I change any plans?" },
  { label: "Explain an error", text: "I will paste an error next. Explain the cause and the smallest fix." },
  { label: "Plan a workflow", text: "Turn this job into a short list of steps an agent could run." },
] as const;

type AgentOption = { id: string; name: string };

export function AssistantScreen({
  agent,
  agents = [],
  conversationId = null,
  conversationTitle = null,
  creditsAdded = false,
}: {
  agent: { id: string; name: string; graph: AgentGraph } | null;
  /** All of the user's agents, for the "who answers" picker. */
  agents?: AgentOption[];
  conversationId?: string | null;
  conversationTitle?: string | null;
  creditsAdded?: boolean;
}) {
  if (!agent) {
    return (
      <Shell>
        <EmptyCopy />
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Create an agent first, then come back and talk to it here.{" "}
          <Link href="/templates" className="text-foreground underline underline-offset-2">
            Browse templates
          </Link>
        </p>
      </Shell>
    );
  }
  // Keyed by agent: switching agents (picker, or a sidebar chat of another agent) starts
  // from a clean chat.
  return (
    <Ready
      key={agent.id}
      agent={agent}
      agents={agents}
      conversationId={conversationId}
      conversationTitle={conversationTitle}
      creditsAdded={creditsAdded}
    />
  );
}

function Ready({
  agent,
  agents,
  conversationId: initialId,
  conversationTitle,
  creditsAdded = false,
}: {
  agent: { id: string; name: string; graph: AgentGraph };
  agents: AgentOption[];
  conversationId: string | null;
  conversationTitle: string | null;
  creditsAdded?: boolean;
}) {
  const router = useRouter();
  const getGraph = useCallback(() => agent.graph, [agent.graph]);
  const chat = useAgentChat({ agentId: agent.id, getGraph, source: "assistant" });
  const { reset, loadConversation } = chat;
  // The conversation id from the URL (?c=) that the chat last followed.
  const synced = useRef<string | null>(null);
  const toldCredits = useRef(false);
  const [draft, setDraft] = useState("");
  const [more, setMore] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const empty = chat.messages.length === 0 && !chat.isLoadingHistory;

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.messages]);

  // Keep the URL and the chat in step. The URL wins: ?c=<id> is the open conversation.
  useEffect(() => {
    // 1. The URL changed (sidebar chat, New chat, back/forward): follow it.
    if (initialId !== synced.current) {
      synced.current = initialId;
      if (!initialId) reset();
      else if (chat.conversationId !== initialId) void loadConversation(initialId);
      return; // the chat is about to change, so don't write the URL in this pass
    }
    // 2. A new conversation has finished its first reply: put its id in the URL so the
    // header title, the sidebar and a reload all point at it.
    if (!initialId && chat.conversationId && !chat.isRunning) {
      router.replace(`/assistant?c=${chat.conversationId}`, { scroll: false });
    }
  }, [initialId, chat.conversationId, chat.isRunning, reset, loadConversation, router]);

  /** Start a fresh conversation with the same agent and drop ?c= from the URL. */
  function newChat() {
    reset();
    if (initialId) router.push(`/assistant?agent=${agent.id}`, { scroll: false });
  }

  useEffect(() => {
    if (!empty) return;
    inputRef.current?.focus();
  }, [empty]);

  useEffect(() => {
    if (!creditsAdded || toldCredits.current) return;
    toldCredits.current = true;
    toast.success("Credits added", { description: "The pack is on this account." });
    router.replace(initialId ? `/assistant?c=${initialId}` : `/assistant?agent=${agent.id}`, { scroll: false });
  }, [creditsAdded, initialId, agent.id, router]);

  useEffect(() => {
    const focus = () => inputRef.current?.focus();
    window.addEventListener("assistant-focus", focus);
    return () => window.removeEventListener("assistant-focus", focus);
  }, []);

  function submit(text = draft) {
    const message = text.trim();
    if (!message || chat.isRunning) return;
    chat.send(message);
    setDraft("");
  }

  const toolIdForName = useCallback(
    (name: string, nodeId: string | null) => {
      const nodes = agent.graph.nodes;
      const byId = nodeId ? nodes.find((n) => n.id === nodeId) : undefined;
      if (byId?.type === "tool") return byId.data.toolId;
      const byName = nodes.find((n) => n.type === "tool" && n.data.name === name);
      return byName?.type === "tool" ? byName.data.toolId : name;
    },
    [agent.graph],
  );

  const tools = agent.graph.nodes.flatMap((n) => (n.type === "tool" ? [n.data] : []));
  const picker = (
    <AgentPicker
      agents={agents}
      current={agent}
      // A different agent means a new chat: the page re-renders with that agent (see the
      // key above).
      onSwitch={(id) => router.push(`/assistant?agent=${id}`, { scroll: false })}
    />
  );

  return (
    <Shell dots={empty}>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center px-4 pb-16">
            <EmptyCopy />
            <Composer
              className="mt-8"
              draft={draft}
              setDraft={setDraft}
              running={chat.isRunning}
              onSubmit={() => submit()}
              onStop={chat.stop}
              tools={tools}
              canvasHref={`/agents/${agent.id}`}
              onNewChat={newChat}
              inputRef={inputRef}
              picker={picker}
            />
            <div className="mt-4 flex max-w-3xl flex-wrap items-center justify-center gap-2">
              {(more ? [...STARTERS, ...MORE.map((item) => ({ ...item, icon: SparklesIcon }))] : STARTERS).map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setDraft(item.text);
                    inputRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border bg-background/80 px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
                >
                  <item.icon className="size-3.5" />
                  {item.label}
                </button>
              ))}
              <button type="button" onClick={() => setMore((v) => !v)} className="px-2 text-sm text-muted-foreground hover:text-foreground">
                {more ? "See less" : "See all"} <span aria-hidden>⌄</span>
              </button>
            </div>
            <LineCue className="mt-5 text-center text-sm" />
          </div>
        ) : (
          <div className="animate-in fade-in flex min-h-0 flex-1 flex-col bg-background duration-500 dark:bg-[#121212]">
            <div className="flex h-11 shrink-0 items-center border-b px-4 text-sm font-medium">
              <span className="truncate">{conversationTitle || chat.messages.find((m) => m.role === "user")?.content || agent.name}</span>
            </div>
            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
              <div className="mx-auto grid max-w-2xl gap-5">
                {chat.isLoadingHistory ? (
                  <Loader2Icon className="mx-auto size-5 animate-spin text-muted-foreground" />
                ) : (
                  chat.messages.map((m) => <ChatMessage key={m.id} message={m} toolIdForName={toolIdForName} layout="thread" />)
                )}
              </div>
            </div>
            <div className="px-4 pt-2 pb-4">
              <Composer
                draft={draft}
                setDraft={setDraft}
                running={chat.isRunning}
                onSubmit={() => submit()}
                onStop={chat.stop}
                tools={tools}
                canvasHref={`/agents/${agent.id}`}
                onNewChat={newChat}
                placeholder="Ask anything…"
                inputRef={inputRef}
                picker={picker}
              />
              <p className="mt-2 text-center text-[11px] text-muted-foreground">Preview version. AI can make mistakes; always verify responses.</p>
            </div>
          </div>
        )}
        <aside
          className={cn(
            "min-h-0 shrink-0 overflow-hidden transition-[height,width,opacity] duration-500 ease-out motion-reduce:transition-none",
            empty
              ? "h-0 w-full border-transparent opacity-0 lg:w-0"
              : "h-[42%] w-full border-t opacity-100 lg:h-auto lg:w-[min(46%,640px)] lg:border-t-0 lg:border-l",
          )}
        >
          {!empty && <WorkflowPreview name={agent.name} graph={agent.graph} href={`/agents/${agent.id}`} />}
        </aside>
      </div>
    </Shell>
  );
}

function Shell({ history, children, dots }: { history?: ReactNode; children: ReactNode; dots?: boolean }) {
  return (
    <div className="relative flex h-[calc(100svh-3.5rem)] min-h-0 flex-col overflow-hidden bg-background dark:bg-[#121212]">
      {dots && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 text-foreground/20 [mask-image:linear-gradient(to_bottom,black_50%,transparent)] dark:text-foreground/15 dark:[mask-image:none]"
          style={{
            backgroundImage: "radial-gradient(circle, currentColor 1px, transparent 1px)",
            backgroundSize: "18px 18px",
          }}
        />
      )}
      {history ? <div className="relative z-10 flex items-center px-4 py-3">{history}</div> : null}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  );
}

function EmptyCopy() {
  return (
    <h1 className="flex items-center gap-2 text-xl font-medium tracking-tight">
      <SparklesIcon className="size-5" /> What do you want to automate?
    </h1>
  );
}

/** Which agent answers, a link to open it on the canvas, and a switcher when there are several. */
function AgentPicker({
  agents,
  current,
  onSwitch,
}: {
  agents: AgentOption[];
  current: AgentOption;
  onSwitch: (agentId: string) => void;
}) {
  return (
    <div className="flex min-w-0 items-center">
      {agents.length > 1 ? (
        <Select value={current.id} onValueChange={onSwitch}>
          <SelectTrigger
            size="sm"
            className="min-w-0 max-w-48 border-0 bg-transparent px-2 text-xs text-muted-foreground shadow-none hover:bg-foreground/5 hover:text-foreground dark:bg-transparent"
            aria-label="Agent that answers"
            title="Agent that answers. Switching starts a new chat."
          >
            <BotIcon className="size-3.5" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {agents.map((option) => (
              <SelectItem key={option.id} value={option.id}>
                {option.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <span className="inline-flex min-w-0 items-center gap-1.5 px-2 text-xs text-muted-foreground" title="Agent that answers">
          <BotIcon className="size-3.5 shrink-0" />
          <span className="truncate">{current.name}</span>
        </span>
      )}
      <Link
        href={`/agents/${current.id}`}
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        aria-label={`Open ${current.name} on the canvas`}
        title="Open on canvas"
      >
        <ExternalLinkIcon className="size-3.5" />
      </Link>
    </div>
  );
}

type SpeechRec = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0?: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function chromeSpeech(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const host = window as Window & { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null;
}

/** Chrome's built-in speech recognition. Words land in the composer; they are not sent. */
function useChromeSpeech(draft: string, setDraft: (value: string) => void) {
  const recRef = useRef<SpeechRec | null>(null);
  const [listening, setListening] = useState(false);

  const stop = useCallback(() => recRef.current?.stop(), []);

  useEffect(() => () => recRef.current?.abort(), []);

  const toggle = useCallback(() => {
    if (recRef.current) {
      recRef.current.stop();
      return;
    }
    const Ctor = chromeSpeech();
    if (!Ctor) {
      toast.error("Voice input needs Chrome", { description: "This browser has no built-in speech recognition." });
      return;
    }
    const rec = new Ctor();
    // Spoken words are appended to whatever was typed when listening started.
    const base = draft.trim();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = navigator.language || "en-US";
    rec.onresult = (event) => {
      let spoken = "";
      for (let i = 0; i < event.results.length; i++) {
        spoken += event.results[i]?.[0]?.transcript ?? "";
      }
      const next = `${base ? `${base} ` : ""}${spoken}`.trim();
      setDraft(next.slice(0, 20000));
    };
    rec.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        toast.error("Microphone blocked", { description: "Allow the microphone for this site in Chrome, then try again." });
      } else if (event.error !== "aborted" && event.error !== "no-speech") {
        toast.error("Could not hear that", { description: "Try again." });
      }
    };
    rec.onend = () => {
      recRef.current = null;
      setListening(false);
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      recRef.current = null;
      toast.error("Could not start listening", { description: "Allow the microphone, then try again." });
    }
  }, [draft, setDraft]);

  return { listening, toggle, stop };
}

function Composer({
  draft,
  setDraft,
  running,
  onSubmit,
  onStop,
  tools,
  canvasHref,
  onNewChat,
  className,
  placeholder = "Tell me what to build or ask a question",
  inputRef,
  picker,
}: {
  draft: string;
  setDraft: (value: string) => void;
  running: boolean;
  onSubmit: () => void;
  onStop: () => void;
  tools: { toolId: string; label: string }[];
  canvasHref: string;
  onNewChat: () => void;
  className?: string;
  placeholder?: string;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  /** Shows which agent answers (and lets the user switch). */
  picker?: ReactNode;
}) {
  const voice = useChromeSpeech(draft, setDraft);
  return (
    <form
      className={cn("mx-auto w-full max-w-xl", className)}
      onSubmit={(e) => {
        e.preventDefault();
        voice.stop();
        onSubmit();
      }}
    >
      <div className="rounded-2xl border bg-card/90 shadow-sm dark:border-white/10 dark:bg-[#1c1c1c] dark:shadow-none">
        <Textarea
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSubmit();
            }
          }}
          rows={2}
          maxLength={20000}
          placeholder={placeholder}
          aria-label="Message"
          className="min-h-16 resize-none border-0 bg-transparent px-4 pt-4 shadow-none focus-visible:ring-0 dark:placeholder:text-neutral-500"
        />
        <div className="flex items-center px-3 pt-1 pb-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/5" aria-label="More">
                <PlusIcon className="size-4" strokeWidth={1.75} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuItem onSelect={onNewChat}>New chat</DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={canvasHref}>Open on canvas</Link>
              </DropdownMenuItem>
              {tools.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Tools on this agent</DropdownMenuLabel>
                  {tools.map((tool) => (
                    <DropdownMenuItem key={tool.toolId} disabled>
                      {tool.label}
                    </DropdownMenuItem>
                  ))}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {picker}
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={voice.toggle}
              aria-pressed={voice.listening}
              aria-label={voice.listening ? "Stop voice input" : "Start voice input"}
              className={cn(
                "inline-flex size-8 items-center justify-center rounded-full",
                voice.listening ? "bg-brand/15 text-brand" : "text-muted-foreground hover:bg-foreground/5",
              )}
            >
              <AudioLinesIcon className={cn("size-4", voice.listening && "motion-safe:animate-pulse")} />
            </button>
            {running ? (
              <button type="button" onClick={onStop} aria-label="Stop" className="inline-flex size-8 items-center justify-center rounded-full bg-[#c98998] text-white hover:bg-[#be7d8d]">
                <SquareIcon className="size-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="Send"
                className="inline-flex size-8 items-center justify-center rounded-full bg-[#c98998] text-white hover:bg-[#be7d8d] disabled:opacity-70"
              >
                <ArrowUpIcon className="size-4" strokeWidth={2.25} />
              </button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
