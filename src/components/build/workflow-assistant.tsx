"use client";

import { ArrowUpIcon, EyeIcon, EyeOffIcon, PlusIcon, SquareIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getBuilderChat } from "@/lib/actions/build-chat";
import { getWorkflowCanvas } from "@/lib/actions/workflow-canvas";
import type { AgentGraph } from "@/lib/agents/schema";
import { cn } from "@/lib/utils";
import { ReadOnlyCanvas } from "@/components/builder/readonly-canvas";
import { ApprovalCard } from "@/components/chat/approval-card";
import type { PendingApprovalSummary } from "@/lib/actions/approvals";

interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  steps?: string[];
  streaming?: boolean;
  approval?: PendingApprovalSummary | null;
}

/**
 * Item 12 — the editor's "Open in Assistant" split view (n8n's shape):
 * the build assistant on the left, focused on ONE workflow, and the live
 * workflow canvas on the right. The canvas refreshes after every turn, so
 * edits the assistant makes appear beside the chat. The composer carries
 * the workflow context chip; closing it returns to the plain build chat.
 */
export function WorkflowAssistant({
  agentId,
  initialName,
  initialPublished,
  initialGraph,
}: {
  agentId: string;
  initialName: string;
  initialPublished: boolean;
  initialGraph: AgentGraph;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [published, setPublished] = useState(initialPublished);
  const [graph, setGraph] = useState<AgentGraph>(initialGraph);
  const [previewHidden, setPreviewHidden] = useState(false);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const chatIdRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem(`wf-assistant-${agentId}`);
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

  const refreshCanvas = useCallback(async () => {
    const fresh = await getWorkflowCanvas(agentId).catch(() => null);
    if (fresh) {
      setName(fresh.name);
      setPublished(fresh.published);
      setGraph(fresh.graph);
    }
  }, [agentId]);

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
      const patch = (fn: (m: AssistantMessage) => AssistantMessage) =>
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
              | {
                  type: "approval";
                  approvalId: string;
                  agentName: string;
                  nodeLabel: string;
                  question: string;
                  previewText: string;
                }
              | { type: "done"; chatId: string }
              | { type: "error"; message: string };
            if (event.type === "chat") {
              chatIdRef.current = event.chatId;
              localStorage.setItem(`wf-assistant-${agentId}`, event.chatId);
            } else if (event.type === "text") {
              patch((m) => ({ ...m, content: m.content + event.text }));
            } else if (event.type === "step") {
              patch((m) => ({ ...m, steps: [...(m.steps ?? []), event.label] }));
            } else if (event.type === "approval") {
              patch((m) => ({
                ...m,
                approval: {
                  id: event.approvalId,
                  agentName: event.agentName,
                  nodeLabel: event.nodeLabel,
                  question: event.question,
                  previewText: event.previewText,
                },
              }));
            } else if (event.type === "error") {
              patch((m) => ({ ...m, content: m.content || event.message }));
            }
          }
        }
        patch((m) => ({ ...m, streaming: false }));
        await refreshCanvas();
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          patch((m) => ({ ...m, streaming: false, content: m.content || (error as Error).message }));
        } else {
          patch((m) => ({ ...m, streaming: false }));
        }
      } finally {
        setBusy(false);
      }
    },
    [agentId, busy, refreshCanvas],
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b px-4 py-2.5">
        <Link href={`/agents/${agentId}`} className="text-sm text-muted-foreground hover:text-foreground">
          ← Editor
        </Link>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
        <Badge variant={published ? "default" : "secondary"}>{published ? "Published" : "Not published"}</Badge>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setPreviewHidden((hidden) => !hidden)}
          aria-label={previewHidden ? "Show preview" : "Hide preview"}
          title={previewHidden ? "Show preview" : "Hide preview"}
        >
          {previewHidden ? <EyeIcon className="size-4" /> : <EyeOffIcon className="size-4" />}
          <span className="hidden sm:inline">{previewHidden ? "Show preview" : "Hide preview"}</span>
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Chat column */}
        <div className={cn("flex min-h-0 flex-col", previewHidden ? "flex-1" : "h-1/2 lg:h-auto lg:w-[46%] lg:flex-none")}>
          <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.length === 0 ? (
              <div className="rounded-xl bg-muted/60 px-4 py-3 text-sm">
                You&apos;re editing <span className="font-medium">{name}</span>. Ask me to rename it, add or
                change a block, explain what it does, or run it — I&apos;ll make the change and the canvas
                beside you will update.
              </div>
            ) : null}
            {messages.map((m) => (
              <div key={m.id}>
                {m.role === "user" ? (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl bg-muted px-3.5 py-2.5 text-sm whitespace-pre-wrap">
                      {m.content}
                    </div>
                  </div>
                ) : (
                  <div className="text-sm">
                    {m.steps && m.steps.length > 0 ? (
                      <div className="mb-2 space-y-1 border-l-2 border-muted pl-3">
                        {m.steps.map((step, i) => (
                          <p key={i} className="text-xs text-muted-foreground">
                            {step}
                          </p>
                        ))}
                      </div>
                    ) : null}
                    <div className="whitespace-pre-wrap">{m.content}</div>
                    {m.streaming && !m.content ? (
                      <p className="text-muted-foreground">Thinking…</p>
                    ) : null}
                    {m.approval ? (
                      <ApprovalCard
                        approvalId={m.approval.id}
                        agentName={m.approval.agentName}
                        nodeLabel={m.approval.nodeLabel}
                        question={m.approval.question}
                        previewText={m.approval.previewText}
                        showOutcome
                        onDecided={() => void refreshCanvas()}
                      />
                    ) : null}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="shrink-0 px-4 pb-4">
            <div className="rounded-2xl border bg-card shadow-sm">
              <div className="flex items-center gap-2 px-3 pt-2.5">
                <span className="flex items-center gap-1.5 rounded-full bg-[#d23b72]/10 px-2.5 py-1 text-xs font-medium text-[#d23b72]">
                  {name}
                  <button
                    type="button"
                    aria-label="Remove workflow context"
                    title="Stop focusing on this workflow"
                    onClick={() => router.push("/build")}
                    className="rounded-full hover:bg-[#d23b72]/20"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                </span>
              </div>
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send(input);
                  }
                }}
                placeholder="Ask anything..."
                className="min-h-16 resize-none border-0 shadow-none focus-visible:ring-0"
                aria-label="Message"
              />
              <div className="flex items-center justify-between px-2.5 pb-2.5">
                <button
                  type="button"
                  disabled
                  title="Add context is not available while editing a workflow"
                  aria-label="Add context"
                  className="flex size-9 items-center justify-center rounded-full border text-muted-foreground opacity-50"
                >
                  <PlusIcon className="size-4" />
                </button>
                {busy ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    aria-label="Stop"
                    className="flex size-9 items-center justify-center rounded-full bg-foreground text-background"
                  >
                    <SquareIcon className="size-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void send(input)}
                    disabled={!input.trim()}
                    aria-label="Send"
                    className="flex size-9 items-center justify-center rounded-full bg-[#d23b72] text-white disabled:opacity-40"
                  >
                    <ArrowUpIcon className="size-4" />
                  </button>
                )}
              </div>
            </div>
            <p className="pt-2 text-center text-xs text-muted-foreground">
              Changes the assistant makes are saved to this workflow and shown on the canvas.
            </p>
          </div>
        </div>

        {/* Artifacts / canvas column */}
        {!previewHidden ? (
          <div className="flex min-h-0 flex-1 flex-col border-t lg:border-t-0 lg:border-l">
            <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
              <p className="truncate text-xs font-medium text-muted-foreground">
                Preview — this is the workflow as it is saved now
              </p>
              <Button asChild variant="ghost" size="sm">
                <Link href={`/agents/${agentId}`}>Open in editor</Link>
              </Button>
            </div>
            <div className="relative min-h-0 flex-1">
              <ReadOnlyCanvas graph={graph} />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
