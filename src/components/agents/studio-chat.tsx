"use client";

import { SendIcon, SquareIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getBuilderChat } from "@/lib/actions/build-chat";
import { cn } from "@/lib/utils";

interface StudioMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  steps?: string[];
  streaming?: boolean;
}

const JOB_CARDS = [
  { title: "Morning news brief", line: "A daily summary of today's top headlines", prompt: "Build a Morning news brief agent: every day it gathers today's top headlines, writes a one-sentence summary of each with a source link, and keeps the whole brief short." },
  { title: "Process incoming emails", line: "Reads new emails and updates a calendar or sheet", prompt: "Build an agent that processes incoming emails: it reads new emails, picks out the important points and any dates or tasks, and keeps a tidy summary." },
  { title: "Qualify new leads", line: "Scores and routes leads from a CRM or form", prompt: "Build an agent that qualifies new leads: given a lead's details it scores how good a fit they are, explains the score, and says what the next step should be." },
  { title: "Propose meeting times", line: "Finds open slots and suggests times", prompt: "Build an agent that proposes meeting times: given someone's availability it finds open slots and suggests the best times in a friendly message." },
];

/**
 * The studio's left panel in Build mode: the same Build-with-AI assistant as
 * /build, focused on this one agent (the API scopes it with focusAgentId).
 * The chat id is kept per agent in this browser, like a draft thread.
 */
export function StudioChat({ agentId, agentName, onAgentChanged }: { agentId: string; agentName: string; onAgentChanged: () => void }) {
  const [messages, setMessages] = useState<StudioMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const chatIdRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem(`studio-chat-${agentId}`);
    if (!saved) return;
    chatIdRef.current = saved;
    void getBuilderChat(saved).then((chat) => {
      if (chat) {
        setMessages(chat.messages.map((m) => ({ id: m.id, role: m.role, content: m.content })));
      }
    });
  }, [agentId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || busy) return;
      setInput("");
      setBusy(true);
      const assistantId = crypto.randomUUID();
      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: "user", content: message },
        { id: assistantId, role: "assistant", content: "", steps: [], streaming: true },
      ]);
      const patch = (fn: (m: StudioMessage) => StudioMessage) =>
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? fn(m) : m)));
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const res = await fetch("/api/build-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chatId: chatIdRef.current, message, focusAgentId: agentId }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? `Request failed (${res.status})`);
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split("\n\n");
          buffer = parts.pop() ?? "";
          for (const part of parts) {
            const line = part.trim();
            if (!line.startsWith("data:")) continue;
            const event = JSON.parse(line.slice(5)) as
              | { type: "chat"; chatId: string }
              | { type: "text"; text: string }
              | { type: "step"; label: string }
              | { type: "created"; agentId: string; name: string }
              | { type: "done"; chatId: string }
              | { type: "error"; message: string };
            if (event.type === "chat") {
              chatIdRef.current = event.chatId;
              localStorage.setItem(`studio-chat-${agentId}`, event.chatId);
            } else if (event.type === "text") {
              patch((m) => ({ ...m, content: m.content + event.text }));
            } else if (event.type === "step") {
              patch((m) => ({ ...m, steps: [...(m.steps ?? []), event.label] }));
            } else if (event.type === "error") {
              patch((m) => ({ ...m, content: m.content || event.message }));
            }
          }
        }
        patch((m) => ({ ...m, streaming: false }));
        onAgentChanged();
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          patch((m) => ({ ...m, streaming: false, content: m.content || (error as Error).message }));
        } else {
          patch((m) => ({ ...m, streaming: false }));
        }
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
    },
    [agentId, busy, onAgentChanged],
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <div>
            <p className="text-base font-medium">What should your agent do?</p>
            <p className="mt-1 text-sm text-muted-foreground">Tell me the job. I'll handle the setup.</p>
            <div className="mt-4 grid gap-2">
              {JOB_CARDS.map((card) => (
                <button
                  key={card.title}
                  onClick={() => void send(card.prompt)}
                  className="rounded-xl border p-3 text-left hover:bg-muted/50"
                >
                  <span className="block text-sm font-medium">{card.title}</span>
                  <span className="block text-xs text-muted-foreground">{card.line}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-foreground px-3.5 py-2.5 text-sm text-background">{m.content}</div>
              </div>
            ) : (
              <div key={m.id} className="text-sm">
                {m.steps && m.steps.length > 0 && (
                  <div className="mb-2 space-y-1">
                    {m.steps.map((s, i) => (
                      <p key={i} className="text-xs text-muted-foreground">
                        ✓ {s}
                      </p>
                    ))}
                  </div>
                )}
                <p className="whitespace-pre-wrap">{m.content || (m.streaming ? "Working…" : "")}</p>
              </div>
            ),
          )
        )}
      </div>
      <div className="border-t p-3">
        <div className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            rows={2}
            placeholder={messages.length === 0 ? `Describe ${agentName}'s job…` : "Ask anything…"}
            className="min-h-11 resize-none"
          />
          {busy ? (
            <Button size="icon" variant="outline" onClick={() => abortRef.current?.abort()} aria-label="Stop">
              <SquareIcon className="size-4" />
            </Button>
          ) : (
            <Button size="icon" onClick={() => void send(input)} disabled={!input.trim()} aria-label="Send" className={cn("shrink-0")}>
              <SendIcon className="size-4" />
            </Button>
          )}
        </div>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">Preview version. AI can make mistakes; always verify responses.</p>
      </div>
    </div>
  );
}
