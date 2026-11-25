"use client";

import { Loader2Icon, PlayIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import type { AgentGraph } from "@/lib/agents/schema";
import type { RunEvent } from "@/lib/runtime/events";
import { cn } from "@/lib/utils";

/** Minimal SSE reader (same framing as the test chat's). */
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
      if (data) yield JSON.parse(data) as RunEvent;
    }
  }
}

type RunPhase = "idle" | "running" | "success" | "error" | "stopped";

/**
 * "Run workflow": executes the canvas directly with one input — no chat, no
 * history. Events also light up the canvas through the builder's onEvents.
 */
export function WorkflowRunDialog({
  open,
  onOpenChange,
  agentId,
  getGraph,
  blockingError,
  onEvents,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agentId: string;
  getGraph: () => AgentGraph;
  blockingError: string | null;
  onEvents: (events: RunEvent[]) => void;
}) {
  const [input, setInput] = useState("");
  const [phase, setPhase] = useState<RunPhase>("idle");
  const [output, setOutput] = useState("");
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [creditsUsed, setCreditsUsed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  async function run() {
    if (abortRef.current) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase("running");
    setOutput("");
    setNotices([]);
    setError(null);
    setCreditsUsed(0);
    // The canvas glow starts from a clean slate, like a test-chat run.
    onEventsRef.current([{ type: "run_start", conversationId: "" }]);

    try {
      const response = await fetch(`/api/agents/${agentId}/workflow-run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input, graph: getGraph() }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? `The run could not start (${response.status}).`);
      }
      let finalOutput = "";
      let failed: string | null = null;
      let stoppedRun = false;
      for await (const event of readServerSentEvents(response.body)) {
        onEventsRef.current([event]);
        switch (event.type) {
          case "text":
            setOutput((current) => current + event.text);
            break;
          case "notice":
            setNotices((current) => [...current, event.message]);
            break;
          case "error":
            failed = event.message;
            break;
          case "stopped":
            stoppedRun = true;
            break;
          case "workflow_done":
            finalOutput = event.output;
            setCreditsUsed(event.creditsUsed);
            break;
          default:
            break;
        }
      }
      if (finalOutput) setOutput(finalOutput);
      if (failed) {
        setError(failed);
        setPhase("error");
      } else if (stoppedRun) {
        setPhase("stopped");
      } else {
        setPhase("success");
      }
      // Let the credit balance and run lists refresh, like the test chat does.
      window.dispatchEvent(new CustomEvent("builderai:run-finished", { detail: { conversationId: null } }));
    } catch (runError) {
      if (controller.signal.aborted) {
        setPhase("stopped");
      } else {
        setError(runError instanceof Error ? runError.message : "The run failed.");
        setPhase("error");
      }
    } finally {
      abortRef.current = null;
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) abortRef.current?.abort();
        onOpenChange(next);
      }}
    >
      <DialogContent className="gap-4 p-5 sm:max-w-[32rem]">
        <DialogHeader className="pr-8">
          <DialogTitle>Run workflow</DialogTitle>
          <DialogDescription>
            Runs the canvas directly with this input — no chat, no history. One run spends 1 credit, like a chat run.
          </DialogDescription>
        </DialogHeader>

        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={3}
          maxLength={20_000}
          placeholder="Input for this run… (a Loop reads it line by line)"
          disabled={phase === "running"}
        />
        {blockingError && <p className="text-xs text-destructive">{blockingError}</p>}

        <div className="flex items-center gap-2">
          {phase === "running" ? (
            <Button type="button" variant="secondary" onClick={() => abortRef.current?.abort()}>
              <SquareIcon className="fill-current" /> Stop
            </Button>
          ) : (
            <Button type="button" onClick={run} disabled={!!blockingError}>
              <PlayIcon /> Run
            </Button>
          )}
          <span
            className={cn(
              "text-xs",
              phase === "error" ? "text-destructive" : phase === "success" ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground",
            )}
            role="status"
          >
            {phase === "running" && (
              <span className="inline-flex items-center gap-1.5">
                <Loader2Icon className="size-3.5 animate-spin" /> Running…
              </span>
            )}
            {phase === "success" && `Done${creditsUsed ? " · 1 credit used" : " · no credit used"}`}
            {phase === "stopped" && "Stopped"}
            {phase === "error" && (error ?? "The run failed.")}
          </span>
        </div>

        {(output || notices.length > 0) && (
          <ScrollArea className="max-h-[40vh] rounded-lg border bg-muted/30">
            <div className="grid gap-2 p-3">
              {notices.map((notice, i) => (
                <p key={i} className="text-xs text-muted-foreground">
                  {notice}
                </p>
              ))}
              {output && <pre className="text-sm break-words whitespace-pre-wrap">{output}</pre>}
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
}
