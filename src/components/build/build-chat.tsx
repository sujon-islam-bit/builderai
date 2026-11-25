"use client";

import { ArrowUpIcon, BotIcon, LoaderCircleIcon, PlusIcon, WandSparklesIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface BuildChatSummary {
  id: string;
  title: string;
}

export interface BuildChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAgentId: string | null;
  createdAgentName: string | null;
}

const SUGGESTIONS = [
  "Build a maths helper that shows its working step by step",
  "Build an agent that summarises long articles into 5 bullet points",
  "Build a friendly support agent for a small online shop",
];

interface LocalMessage extends BuildChatMessage {
  streaming?: boolean;
}

/**
 * Build with AI: a clean chat (nothing hangs under it, like n8n's AI chat).
 * The user describes an agent; the assistant creates it for real, and the
 * created agent shows up here as a card and in the agent list.
 */
export function BuildChat({
  chats,
  initialChatId,
  initialMessages,
}: {
  chats: BuildChatSummary[];
  initialChatId: string | null;
  initialMessages: BuildChatMessage[];
}) {
  const [chatId, setChatId] = useState<string | null>(initialChatId);
  const [chatList, setChatList] = useState(chats);
  const [messages, setMessages] = useState<LocalMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || sending) return;
    setError(null);
    setDraft("");
    setSending(true);
    const tempUser: LocalMessage = { id: `tmp-u-${Date.now()}`, role: "user", content: message, createdAgentId: null, createdAgentName: null };
    const tempAssistant: LocalMessage = { id: `tmp-a-${Date.now()}`, role: "assistant", content: "", createdAgentId: null, createdAgentName: null, streaming: true };
    setMessages((prev) => [...prev, tempUser, tempAssistant]);

    const patchAssistant = (patch: Partial<LocalMessage> | ((m: LocalMessage) => LocalMessage)) =>
      setMessages((prev) =>
        prev.map((m) => (m.id === tempAssistant.id ? (typeof patch === "function" ? patch(m) : { ...m, ...patch }) : m)),
      );

    try {
      const res = await fetch("/api/build-chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chatId, message }),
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
            | { type: "created"; agentId: string; name: string }
            | { type: "done"; chatId: string }
            | { type: "error"; message: string };
          if (event.type === "chat") {
            setChatId(event.chatId);
            window.history.replaceState(null, "", `/build?c=${event.chatId}`);
            setChatList((prev) =>
              prev.some((c) => c.id === event.chatId) ? prev : [{ id: event.chatId, title: message.slice(0, 80) }, ...prev],
            );
          } else if (event.type === "text") {
            patchAssistant((m) => ({ ...m, content: m.content ? `${m.content}\n\n${event.text}` : event.text }));
          } else if (event.type === "created") {
            patchAssistant({ createdAgentId: event.agentId, createdAgentName: event.name });
          } else if (event.type === "error") {
            setError(event.message);
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      patchAssistant({ streaming: false });
      setSending(false);
      inputRef.current?.focus();
    }
  }

  const empty = messages.length === 0;

  return (
    <div className="flex h-[calc(100svh-3.5rem)] flex-col">
      {/* Past build chats + new chat */}
      <div className="flex items-center gap-2 overflow-x-auto px-4 py-2.5">
        <Button asChild size="sm" variant="secondary" className="shrink-0 rounded-full">
          <Link href="/build">
            <PlusIcon className="size-4" /> New build chat
          </Link>
        </Button>
        {chatList.map((c) => (
          <Link
            key={c.id}
            href={`/build?c=${c.id}`}
            className={cn(
              "max-w-44 shrink-0 truncate rounded-full border px-3 py-1.5 text-xs",
              c.id === chatId ? "border-brand/50 bg-brand/10 font-medium" : "text-muted-foreground hover:bg-foreground/5",
            )}
          >
            {c.title}
          </Link>
        ))}
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-3xl gap-5 px-4 py-6">
          {empty ? (
            <div className="grid justify-items-center gap-3 pt-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-brand/12 text-brand">
                <WandSparklesIcon className="size-6" />
              </span>
              <h1 className="text-2xl font-semibold tracking-tight">What do you want to build?</h1>
              <p className="max-w-md text-sm text-muted-foreground">
                Describe the agent in your own words. I will build it for real — it lands in your agent list, ready to open, chat with and schedule.
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void send(s)}
                    className="rounded-full border px-3.5 py-2 text-left text-[13px] hover:bg-foreground/5"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-foreground/6 px-4 py-2.5 text-sm whitespace-pre-wrap dark:bg-white/8">
                    {m.content}
                  </div>
                </div>
              ) : (
                <div key={m.id} className="grid gap-2">
                  <div className="flex gap-2.5">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-brand/12 text-brand">
                      <BotIcon className="size-4" />
                    </span>
                    <div className="min-w-0 text-sm whitespace-pre-wrap">
                      {m.content ||
                        (m.streaming ? (
                          <span className="inline-flex items-center gap-2 text-muted-foreground">
                            <LoaderCircleIcon className="size-4 animate-spin" /> Building…
                          </span>
                        ) : null)}
                    </div>
                  </div>
                  {m.createdAgentId ? (
                    <div className="ml-9 flex flex-wrap items-center gap-3 rounded-xl border border-brand/30 bg-brand/6 px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{m.createdAgentName ?? "Your new agent"}</p>
                        <p className="text-xs text-muted-foreground">Created — it is in your agent list now.</p>
                      </div>
                      <div className="ml-auto flex shrink-0 gap-2">
                        <Button asChild size="sm" variant="secondary">
                          <Link href={`/assistant?agent=${m.createdAgentId}`}>Chat with it</Link>
                        </Button>
                        <Button asChild size="sm">
                          <Link href={`/agents/${m.createdAgentId}`}>Open in builder</Link>
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ),
            )
          )}
          {error ? (
            <p className="rounded-xl border border-red-500/30 bg-red-500/8 px-4 py-3 text-sm text-red-700 dark:text-red-300">{error}</p>
          ) : null}
        </div>
      </div>

      {/* Composer */}
      <div className="px-4 pb-4">
        <form
          className="mx-auto w-full max-w-3xl"
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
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
                  void send(draft);
                }
              }}
              rows={2}
              maxLength={8000}
              placeholder="Describe the agent you want…"
              aria-label="Describe the agent you want"
              className="min-h-14 resize-none border-0 bg-transparent px-4 pt-3.5 shadow-none focus-visible:ring-0"
            />
            <div className="flex items-center px-3 pb-2.5">
              <p className="text-xs text-muted-foreground">1 credit per message · Free with your own API key</p>
              <Button type="submit" size="icon" disabled={sending || !draft.trim()} className="ml-auto rounded-full" aria-label="Send">
                {sending ? <LoaderCircleIcon className="size-4 animate-spin" /> : <ArrowUpIcon className="size-4" />}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
