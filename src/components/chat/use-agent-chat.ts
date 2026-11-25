"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getConversationMessages } from "@/lib/actions/conversations";
import type { AgentGraph } from "@/lib/agents/schema";
import type { RunEvent } from "@/lib/runtime/events";
import { applyRunEvent, emptyTranscript, STOPPED_MESSAGE, type Transcript } from "@/lib/runtime/transcript";

/**
 * Fired on `window` whenever a run ends (done, error or stop), so other parts
 * of the app (chat list, credit balance) can refresh.
 */
export const RUN_FINISHED_EVENT = "builderai:run-finished";
export type RunFinishedDetail = { conversationId: string | null };

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  transcript?: Transcript;
  status: "streaming" | "done" | "error";
}

/**
 * Minimal Server-Sent Events parser for a fetch() response body.
 * (EventSource can't send a POST body, so we read the stream ourselves.)
 */
async function* readServerSentEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<RunEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary: number;
    while ((boundary = buffer.indexOf("\n\n")) !== -1) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = frame
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5))
        .join("\n");
      if (data) yield JSON.parse(data) as RunEvent; // lines starting with ":" are heartbeats
    }
  }
}

/**
 * The transcript a saved message renders from. A run whose reply came from
 * a non-LLM step (e.g. a Set block after an approval) records a trace with
 * notices but no text part — the reply text lives only in `content`, and
 * the renderer shows parts only, so without this the reply would vanish
 * on reload. Append it as a text part whenever the trace has none.
 */
function transcriptWithReply(stored: Transcript | null | undefined, content: string): Transcript {
  const base = stored ?? emptyTranscript();
  if (!content.trim() || base.parts.some((p) => p.kind === "text" && p.text.trim())) return base;
  return { ...base, parts: [...base.parts, { kind: "text", nodeId: "", text: content }] };
}

interface UseAgentChatOptions {
  agentId: string;
  /** Current canvas, so the chat runs unsaved edits */
  getGraph: () => AgentGraph;
  /** Every event is forwarded here (the builder uses it to light up nodes) */
  onEvents?: (events: RunEvent[]) => void;
  /** Where the chat lives; saved on each run so Executions can show how it started */
  source: "builder" | "assistant";
}

export function useAgentChat({ agentId, getGraph, onEvents, source }: UseAgentChatOptions) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const conversationIdRef = useRef<string | null>(null);
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  const updateMessage = useCallback((id: string, fn: (m: ChatMessage) => ChatMessage) => {
    setMessages((all) => all.map((m) => (m.id === id ? fn(m) : m)));
  }, []);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || abortRef.current) return;

      const assistantId = crypto.randomUUID();
      setMessages((all) => [
        ...all,
        { id: crypto.randomUUID(), role: "user", content: message, status: "done" },
        { id: assistantId, role: "assistant", content: "", transcript: emptyTranscript(), status: "streaming" },
      ]);
      setIsRunning(true);
      const controller = new AbortController();
      abortRef.current = controller;

      // Tokens arrive fast; batch them into one React update per animation frame.
      let queue: RunEvent[] = [];
      let frame: number | null = null;
      const flush = () => {
        frame = null;
        const batch = queue;
        queue = [];
        if (batch.length === 0) return;
        onEventsRef.current?.(batch);
        updateMessage(assistantId, (m) => {
          let transcript = m.transcript ?? emptyTranscript();
          let { content, status } = m;
          for (const event of batch) {
            transcript = applyRunEvent(transcript, event);
            if (event.type === "done") {
              content = event.output;
              status = status === "error" ? "error" : "done";
            }
            if (event.type === "error") status = "error";
          }
          return { ...m, transcript, content, status };
        });
      };
      const enqueue = (event: RunEvent) => {
        queue.push(event);
        frame ??= requestAnimationFrame(flush);
      };

      // The conversation this run belongs to (known once `run_start` arrives).
      let runConversationId: string | null = conversationIdRef.current;

      try {
        const response = await fetch(`/api/agents/${agentId}/run`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, conversationId: conversationIdRef.current, graph: getGraph(), source }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? `Request failed (${response.status})`);
        }
        for await (const event of readServerSentEvents(response.body)) {
          if (event.type === "run_start") {
            runConversationId = event.conversationId;
            conversationIdRef.current = event.conversationId;
            setConversationId(event.conversationId);
          }
          enqueue(event);
        }
      } catch (error) {
        if (controller.signal.aborted) {
          // Same event the server records when it sees the disconnect, so saved history matches:
          // running tool cards end as "stopped" and a neutral notice is shown.
          enqueue({ type: "stopped", reason: "user", message: STOPPED_MESSAGE });
        } else {
          enqueue({ type: "error", message: error instanceof Error ? error.message : "Something went wrong" });
        }
      } finally {
        if (frame !== null) cancelAnimationFrame(frame);
        flush();
        updateMessage(assistantId, (m) => (m.status === "streaming" ? { ...m, status: "done" } : m));
        abortRef.current = null;
        setIsRunning(false);
        window.dispatchEvent(
          new CustomEvent<RunFinishedDetail>(RUN_FINISHED_EVENT, { detail: { conversationId: runConversationId } }),
        );
      }
    },
    [agentId, getGraph, updateMessage, source],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  /** Start a fresh conversation (memory resets; the old one stays in history). */
  const reset = useCallback(() => {
    abortRef.current?.abort();
    conversationIdRef.current = null;
    setConversationId(null);
    setMessages([]);
  }, []);

  const loadConversation = useCallback(async (id: string) => {
    abortRef.current?.abort();
    setIsLoadingHistory(true);
    try {
      const stored = await getConversationMessages(id);
      conversationIdRef.current = id;
      setConversationId(id);
      setMessages(
        stored.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          transcript: m.role === "assistant" ? transcriptWithReply(m.transcript, m.content) : undefined,
          status: "done",
        })),
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  // Abort an in-flight run if the builder unmounts.
  useEffect(() => () => abortRef.current?.abort(), []);

  return { messages, conversationId, isRunning, isLoadingHistory, send, stop, reset, loadConversation };
}

export type AgentChat = ReturnType<typeof useAgentChat>;
