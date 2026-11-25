"use client";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClockIcon,
  CopyIcon,
  FileUserIcon,
  LayersIcon,
  LoaderCircleIcon,
  MicIcon,
  MoreHorizontalIcon,
  PlugIcon,
  PlusIcon,
  SparklesIcon,
  Volume2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { ApprovalCard } from "@/components/chat/approval-card";
import { deleteBuilderChat, getBuilderChat, renameBuilderChat } from "@/lib/actions/build-chat";
import { cn } from "@/lib/utils";

export interface BuildChatSummary {
  id: string;
  title: string;
  updatedAt: string;
}

export interface BuildChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAgentId: string | null;
  createdAgentName: string | null;
}

export interface PendingApprovalInfo {
  approvalId: string;
  agentName: string;
  nodeLabel: string;
  question: string;
  previewText: string;
}

interface LocalMessage extends BuildChatMessage {
  streaming?: boolean;
  steps: string[];
  thoughtSeconds: number | null;
  startedAt: number | null;
  /** A run started from this message paused for approval (item 10). Only
   * set on live-streamed messages; after a reload the run waits in the
   * Inbox instead. */
  approval?: PendingApprovalInfo | null;
}

const CONNECTORS = [
  "Gmail",
  "Google Sheets",
  "Google Drive",
  "Google Calendar",
  "Telegram",
  "Slack",
  "Notion",
  "Discord",
  "WhatsApp",
];

function formatThought(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}m ${s}s`;
}

/** The collapsible "Thought for …" step list above an assistant message. */
function ThoughtBlock({ message }: { message: LocalMessage }) {
  const [open, setOpen] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const live = Boolean(message.streaming && message.startedAt);
  useEffect(() => {
    if (!live || !message.startedAt) return;
    const startedAt = message.startedAt;
    const tick = () => setElapsed((Date.now() - startedAt) / 1000);
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [live, message.startedAt]);
  if (message.steps.length === 0 && !live) return null;
  const seconds = live ? elapsed : (message.thoughtSeconds ?? 0);
  return (
    <div className="mb-1.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        aria-expanded={open}
      >
        {live ? "Thinking…" : `Thought for ${formatThought(seconds)}`}
        <ChevronRightIcon className={cn("size-4 transition-transform", open && "rotate-90")} />
      </button>
      {open && (
        <div className="mt-1.5 grid gap-1.5 border-l pl-4">
          {message.steps.map((step, i) => (
            <p key={i} className="flex items-center gap-2 text-sm text-muted-foreground">
              <SparklesIcon className="size-3.5 shrink-0" /> {step}
            </p>
          ))}
          {live && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircleIcon className="size-3.5 animate-spin" /> Working…
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Copy + Read aloud actions under a finished assistant message. */
function MessageActions({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy");
    }
  }
  function readAloud() {
    if (speaking) {
      window.speechSynthesis?.cancel();
      setSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(content.slice(0, 1200));
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis?.cancel();
    window.speechSynthesis?.speak(utterance);
    setSpeaking(true);
  }
  const btn = "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground";
  return (
    <div className="mt-1.5 flex items-center gap-1">
      <button type="button" className={btn} onClick={() => void copy()}>
        {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />} {copied ? "Copied" : "Copy"}
      </button>
      <button type="button" className={btn} onClick={readAloud}>
        <Volume2Icon className="size-3.5" /> {speaking ? "Stop" : "Read aloud"}
      </button>
    </div>
  );
}

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

/**
 * The Build-with-AI chat, structured like n8n's AI Assistant: a Chat history
 * dropdown, a centred empty state ("What do you want to automate?"), plain
 * assistant text with a "Thought for …" step block, and a composer card with
 * Add context, the approval-mode selector, Dictate and a pink round Send —
 * over a "Personal space" bar.
 */
export function BuildChat({
  chats,
  initialChatId,
  initialMessages,
  projects = [],
  initialSpace = null,
}: {
  chats: BuildChatSummary[];
  initialChatId: string | null;
  initialMessages: BuildChatMessage[];
  projects?: { id: string; name: string }[];
  /** The space the assistant builds into: a project id, or null = Personal. */
  initialSpace?: string | null;
}) {
  const router = useRouter();
  const [chatId, setChatId] = useState<string | null>(initialChatId);
  const [chatList, setChatList] = useState(chats);
  const [messages, setMessages] = useState<LocalMessage[]>(
    initialMessages.map((m) => ({ ...m, steps: [], thoughtSeconds: null, startedAt: null })),
  );
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historySearch, setHistorySearch] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const renameFocused = useRef(false);
  const focusRenameInput = useCallback((el: HTMLInputElement | null) => {
      if (el) setTimeout(() => { el.focus(); el.select(); }, 60);
    }, []);
  const [connectorsOpen, setConnectorsOpen] = useState(false);
  const [space, setSpace] = useState<string | null>(initialSpace);
  const spaceProject = space ? (projects.find((p) => p.id === space) ?? null) : null;
  const [approvalMode, setApprovalMode] = useState<"ask" | "auto">("ask");
  const [listening, setListening] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRec | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem("buildchat-approval-mode");
    if (saved === "auto" || saved === "ask") setApprovalMode(saved);
  }, []);

  // Switching chats from the sidebar changes only the ?c= query param, and
  // the client router does not re-run this page's server reads for that —
  // so follow the URL here and load the newly chosen chat directly. The
  // ref tracks the last URL value seen, so the replaceState done by send()
  // after creating a chat (which the router does not track) never triggers
  // a reload of the conversation already on screen.
  const urlChatId = useSearchParams().get("c");
  const seenUrlChat = useRef(urlChatId);
  useEffect(() => {
    if (seenUrlChat.current === urlChatId) return;
    seenUrlChat.current = urlChatId;
    if (sending) return;
    if (urlChatId === chatId) return;
    if (urlChatId === null) {
      setChatId(null);
      setMessages([]);
      setDraft("");
      setError(null);
      return;
    }
    let cancelled = false;
    getBuilderChat(urlChatId)
      .then((chat) => {
        if (cancelled || !chat) return;
        setChatId(chat.id);
        setMessages(chat.messages.map((m) => ({ ...m, steps: [], thoughtSeconds: null, startedAt: null })));
        setDraft("");
        setError(null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [urlChatId, chatId, sending]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const openChat = chatList.find((c) => c.id === chatId) ?? null;

  /** The header "+" (n8n's new-conversation button): go to a fresh chat.
   * The page keys this component by the open chat's id, so navigating to
   * plain /build remounts it empty — a plain state reset is kept as well
   * for the already-on-a-fresh-chat case, where the URL does not change. */
  function startNewChat() {
    setChatId(null);
    setMessages([]);
    setDraft("");
    setError(null);
    router.push(space ? `/build?space=${space}` : "/build");
  }
  const visibleChats = chatList.filter((c) => c.title.toLowerCase().includes(historySearch.toLowerCase()));
  const empty = messages.length === 0;

  async function send(text: string) {
    const message = text.trim();
    if (!message || sending) return;
    setError(null);
    setDraft("");
    setSending(true);
    const startedAt = Date.now();
    const tempUser: LocalMessage = { id: `tmp-u-${startedAt}`, role: "user", content: message, createdAgentId: null, createdAgentName: null, steps: [], thoughtSeconds: null, startedAt: null };
    const tempAssistant: LocalMessage = { id: `tmp-a-${startedAt}`, role: "assistant", content: "", createdAgentId: null, createdAgentName: null, streaming: true, steps: [], thoughtSeconds: null, startedAt };
    setMessages((prev) => [...prev, tempUser, tempAssistant]);

    const patchAssistant = (patch: Partial<LocalMessage> | ((m: LocalMessage) => LocalMessage)) =>
      setMessages((prev) =>
        prev.map((m) => (m.id === tempAssistant.id ? (typeof patch === "function" ? patch(m) : { ...m, ...patch }) : m)),
      );

    try {
      const res = await fetch("/api/build-chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chatId, message, space }),
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Something went wrong. Try again.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const event = JSON.parse(line.slice(6)) as
            | { type: "chat"; chatId: string }
            | { type: "text"; text: string }
            | { type: "step"; label: string }
            | { type: "created"; agentId: string; name: string }
            | { type: "approval"; approvalId: string; agentName: string; nodeLabel: string; question: string; previewText: string }
            | { type: "done"; chatId: string }
            | { type: "error"; message: string };
          if (event.type === "chat") {
            setChatId(event.chatId);
            window.history.replaceState(null, "", `/build?c=${event.chatId}`);
            setChatList((prev) =>
              prev.some((c) => c.id === event.chatId)
                ? prev
                : [{ id: event.chatId, title: message.slice(0, 80), updatedAt: new Date().toISOString() }, ...prev],
            );
          } else if (event.type === "text") {
            patchAssistant((m) => ({ ...m, content: m.content ? `${m.content}\n\n${event.text}` : event.text }));
          } else if (event.type === "step") {
            patchAssistant((m) => ({ ...m, steps: [...m.steps, event.label] }));
          } else if (event.type === "created") {
            patchAssistant({ createdAgentId: event.agentId, createdAgentName: event.name });
          } else if (event.type === "approval") {
            patchAssistant({
              approval: {
                approvalId: event.approvalId,
                agentName: event.agentName,
                nodeLabel: event.nodeLabel,
                question: event.question,
                previewText: event.previewText,
              },
            });
          } else if (event.type === "error") {
            setError(event.message);
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      patchAssistant((m) => ({ ...m, streaming: false, thoughtSeconds: (Date.now() - startedAt) / 1000 }));
      setSending(false);
      inputRef.current?.focus();
    }
  }

  async function saveRename(id: string) {
    const title = renameDraft.trim();
    setRenamingId(null);
    if (!title) return;
    const result = await renameBuilderChat({ chatId: id, title });
    if (result.ok) setChatList((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
    else toast.error("Could not rename", { description: result.error });
  }

  async function removeChat(id: string) {
    const result = await deleteBuilderChat(id);
    if (!result.ok) {
      toast.error("Could not delete", { description: result.error });
      return;
    }
    setChatList((prev) => prev.filter((c) => c.id !== id));
    if (id === chatId) router.push("/build");
  }

  function setMode(mode: "ask" | "auto") {
    setApprovalMode(mode);
    window.localStorage.setItem("buildchat-approval-mode", mode);
  }

  function dictate() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const host = window as Window & { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const Ctor = host.SpeechRecognition ?? host.webkitSpeechRecognition;
    if (!Ctor) {
      toast.error("Dictation is not available in this browser");
      return;
    }
    const recognition = new Ctor();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      if (transcript) setDraft((d) => (d ? `${d} ${transcript}` : transcript));
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  }

  return (
    <div className="relative flex h-[calc(100svh-3.5rem)] flex-col">
      {/* Header: chat history + new chat */}
      <div className="flex items-center gap-2 px-4 py-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="flex max-w-[60vw] items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-muted">
              <ClockIcon className="size-4 shrink-0" />
              <span className="truncate">{openChat ? openChat.title : "Chat history"}</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[350px] max-w-[92vw] p-2">
            <input
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search conversations..."
              className="mb-2 h-9 w-full rounded-lg border bg-background px-3 text-sm outline-none focus:border-brand"
            />
            <div className="max-h-72 overflow-y-auto">
              <p className="px-2 pt-1 pb-1.5 text-xs font-medium text-muted-foreground">Recent</p>
              {visibleChats.map((c) => (
                <div key={c.id} className="group flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-muted">
                  <SparklesIcon className="size-4 shrink-0 text-muted-foreground" />
                  {renamingId === c.id ? (
                    <input
                      ref={focusRenameInput}
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onFocus={() => { renameFocused.current = true; }}
                      onBlur={() => { if (renameFocused.current) { renameFocused.current = false; void saveRename(c.id); } }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void saveRename(c.id);
                        if (e.key === "Escape") setRenamingId(null);
                      }}
                      className="h-7 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm outline-none"
                    />
                  ) : (
                    <Link href={`/build?c=${c.id}`} className="min-w-0 flex-1 truncate text-sm">
                      {c.title}
                    </Link>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" aria-label="Conversation actions" className="rounded-full p-1 text-muted-foreground hover:bg-background">
                        <MoreHorizontalIcon className="size-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" onCloseAutoFocus={(e) => e.preventDefault()}>
                      <DropdownMenuItem
                        onClick={() => {
                          renameFocused.current = false;
                          setRenamingId(c.id);
                          setRenameDraft(c.title);
                        }}
                      >
                        Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => void removeChat(c.id)}>Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ))}
              {visibleChats.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">No conversations yet.</p>}
            </div>
            <div className="mt-1 border-t pt-1.5">
              <Link href="/build/history" className="block rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                View all
              </Link>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          type="button"
          onClick={startNewChat}
          aria-label="New chat"
          className="ml-auto flex size-9 shrink-0 items-center justify-center rounded-full border hover:bg-muted"
        >
          <PlusIcon className="size-4" />
        </button>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setShowScrollDown(el.scrollHeight - el.scrollTop - el.clientHeight > 240);
        }}
        className="relative min-h-0 flex-1 overflow-y-auto"
      >
        {/* Faint dot pattern under the empty state, like n8n's */}
        {empty && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 opacity-60 [background-image:radial-gradient(circle,#d4d4d4_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_top,black,transparent)] dark:[background-image:radial-gradient(circle,#333_1px,transparent_1px)]"
          />
        )}
        <div className="relative mx-auto grid w-full max-w-[680px] gap-5 px-4 py-6">
          {empty ? (
            <div className="grid justify-items-center gap-3 pt-[10vh] text-center">
              <SparklesIcon className="size-6" />
              <h1 className="text-[22px] font-semibold">What do you want to automate?</h1>
            </div>
          ) : (
            messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl bg-muted px-4 py-2.5 text-sm whitespace-pre-wrap">{m.content}</div>
                </div>
              ) : (
                <div key={m.id}>
                  <ThoughtBlock message={m} />
                  <div className="text-sm whitespace-pre-wrap">
                    {m.content ||
                      (m.streaming ? (
                        <span className="inline-flex items-center gap-2 text-muted-foreground">
                          <LoaderCircleIcon className="size-4 animate-spin" /> Building…
                        </span>
                      ) : null)}
                  </div>
                  {m.createdAgentId ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{m.createdAgentName ?? "Your new agent"}</p>
                        <p className="text-xs text-muted-foreground">Created — it is in your workflow list now.</p>
                      </div>
                      <div className="ml-auto flex shrink-0 gap-2">
                        <Button asChild size="sm" variant="secondary">
                          <Link href={`/agents/${m.createdAgentId}`}>Chat with it</Link>
                        </Button>
                        <Button asChild size="sm">
                          <Link href={`/agents/${m.createdAgentId}`}>Open in builder</Link>
                        </Button>
                      </div>
                    </div>
                  ) : null}
                  {m.approval ? (
                    <div className="mt-2.5">
                      <ApprovalCard
                        approvalId={m.approval.approvalId}
                        agentName={m.approval.agentName}
                        nodeLabel={m.approval.nodeLabel}
                        question={m.approval.question}
                        previewText={m.approval.previewText}
                        showOutcome
                      />
                    </div>
                  ) : null}
                  {m.content && !m.streaming ? <MessageActions content={m.content} /> : null}
                </div>
              ),
            )
          )}
          {error ? (
            <p className="rounded-xl border border-red-500/30 bg-red-500/8 px-4 py-3 text-sm text-red-700 dark:text-red-300">{error}</p>
          ) : null}
        </div>
      </div>

      {showScrollDown && (
        <button
          type="button"
          aria-label="Scroll to bottom"
          onClick={() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })}
          className="absolute bottom-44 left-1/2 z-10 flex size-9 -translate-x-1/2 items-center justify-center rounded-full border bg-background shadow-md hover:bg-muted"
        >
          <ArrowDownIcon className="size-4" />
        </button>
      )}

      {/* Composer */}
      <div className="relative px-4 pb-5">
        <form
          className="mx-auto w-full max-w-[680px]"
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
        >
          <div className="rounded-2xl border bg-card shadow-sm">
            <Textarea
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(draft);
                }
              }}
              rows={3}
              maxLength={8000}
              placeholder="Tell me what to build or ask a question"
              aria-label="Tell me what to build or ask a question"
              className="min-h-16 resize-none border-0 bg-transparent px-4 pt-3.5 shadow-none focus-visible:ring-0"
            />
            <div className="flex items-center gap-1 px-2.5 pb-2.5">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Add context with connectors, files and more"
                    className="flex size-9 shrink-0 items-center justify-center rounded-full border hover:bg-muted"
                  >
                    <PlusIcon className="size-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="start" className="w-48">
                  <DropdownMenuItem disabled title="Arrives with the files phase">
                    Attach files
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setConnectorsOpen(true)}>
                    <PlugIcon className="size-4" /> Connect services
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled title="Arrives with the integrations phase">
                    Connect browser
                  </DropdownMenuItem>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>Skills</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      <DropdownMenuItem disabled>No skills available</DropdownMenuItem>
                      <DropdownMenuItem disabled title="Arrives with the Skills phase">
                        Manage skills
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled title="Arrives with the Skills phase">
                        Create skill
                      </DropdownMenuItem>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  <DropdownMenuItem asChild>
                    <Link href="/settings">Preferences</Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="flex items-center gap-1 rounded-lg px-2 py-2 text-sm hover:bg-muted">
                    {approvalMode === "ask" ? "Ask for approval" : "Auto-approve"}
                    <ChevronDownIcon className="size-4 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="start" className="w-64">
                  <DropdownMenuItem onClick={() => setMode("ask")} className="items-start">
                    <span className="flex-1">
                      <span className="flex items-center gap-1.5 font-medium">
                        Ask for approval {approvalMode === "ask" && <CheckIcon className="size-4" />}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        The assistant will ask before taking actions in workflows and connected apps.
                      </span>
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setMode("auto")} className="items-start">
                    <span className="flex-1">
                      <span className="flex items-center gap-1.5 font-medium">
                        Auto-approve {approvalMode === "auto" && <CheckIcon className="size-4" />}
                      </span>
                      <span className="block text-xs text-muted-foreground">The assistant will act without asking.</span>
                    </span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <span className="ml-auto" />
              <button
                type="button"
                onClick={dictate}
                aria-label="Dictate"
                title="Dictate"
                className={cn("flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-muted", listening && "bg-red-500/10 text-red-500")}
              >
                <MicIcon className="size-4" />
              </button>
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Send"
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-opacity disabled:opacity-40"
              >
                {sending ? <LoaderCircleIcon className="size-4 animate-spin" /> : <ArrowUpIcon className="size-4" />}
              </button>
            </div>
          </div>

          {/* Space bar: which space the assistant builds into (n8n-style). */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="mt-2 flex h-10 w-full items-center gap-2 rounded-xl bg-muted px-3.5 text-sm hover:bg-muted/70">
                {spaceProject ? (
                  <LayersIcon className="size-4 text-muted-foreground" />
                ) : (
                  <FileUserIcon className="size-4 text-muted-foreground" />
                )}
                {spaceProject ? spaceProject.name : "Personal space"}
                <ChevronDownIcon className="ml-auto size-4 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuItem onSelect={() => setSpace(null)}>
                <FileUserIcon className="size-4 text-muted-foreground" />
                <span className="flex flex-1 items-center gap-1.5">
                  Personal space {!spaceProject && <CheckIcon className="size-4" />}
                </span>
              </DropdownMenuItem>
              {projects.map((project) => (
                <DropdownMenuItem key={project.id} onSelect={() => setSpace(project.id)}>
                  <LayersIcon className="size-4 text-muted-foreground" />
                  <span className="flex flex-1 items-center gap-1.5">
                    {project.name} {spaceProject?.id === project.id && <CheckIcon className="size-4" />}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </form>
      </div>

      {/* Connectors modal (structure like n8n's; connecting lands with integrations) */}
      <Dialog open={connectorsOpen} onOpenChange={setConnectorsOpen}>
        <DialogContent className="max-w-[640px]">
          <DialogHeader>
            <DialogTitle>Connectors</DialogTitle>
          </DialogHeader>
          <div className="grid max-h-[55vh] gap-1 overflow-y-auto">
            <div className="flex items-center gap-3 rounded-lg bg-muted px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">Browser Use</p>
                <p className="truncate text-xs text-muted-foreground">Let the agent automate tasks in your browser</p>
              </div>
              <Button size="sm" variant="outline" className="rounded-full" disabled title="Arrives with the integrations phase">
                Set up
              </Button>
            </div>
            {CONNECTORS.map((name) => (
              <div key={name} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-muted/60">
                <p className="min-w-0 flex-1 truncate text-sm">Connect to the {name} MCP Server</p>
                <Button size="sm" variant="outline" className="rounded-full" disabled title="Arrives with the integrations phase — Gmail first">
                  Connect
                </Button>
              </div>
            ))}
            <p className="px-3 pt-2 text-xs text-muted-foreground">
              Connecting goes live with the integrations phase — Gmail first, with approval before anything is sent.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
