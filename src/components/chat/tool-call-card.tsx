"use client";

import { CheckIcon, ChevronRightIcon, CloudIcon, Loader2Icon, SquareIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { ToolIcon } from "@/components/builder/tool-icons";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatDuration } from "@/lib/format";
import type { ChatPart } from "@/lib/runtime/transcript";
import { cn } from "@/lib/utils";

type ToolPart = Extract<ChatPart, { kind: "tool" }>;

const PREVIEW_CHARS = 4000;

function JsonBlock({ label, value }: { label: string; value: unknown }) {
  const [full, setFull] = useState(false);
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  const long = text.length > PREVIEW_CHARS;
  return (
    <div className="grid gap-1">
      <div className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">{label}</div>
      <pre className="max-h-72 overflow-auto rounded-md bg-muted/70 p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-all">
        {long && !full ? `${text.slice(0, PREVIEW_CHARS)}…` : text}
      </pre>
      {long && (
        <button type="button" className="justify-self-start text-[11px] text-brand hover:underline" onClick={() => setFull(!full)}>
          {full ? "Show less" : `Show all (${text.length.toLocaleString()} chars)`}
        </button>
      )}
    </div>
  );
}

/** Tool call badge: shows which tool ran and its status; expands to the exact input and output. */
export function ToolCallCard({ part, toolIdForName }: { part: ToolPart; toolIdForName: (name: string, nodeId: string | null) => string }) {
  return (
    <Collapsible className="rounded-lg border bg-card text-xs">
      <CollapsibleTrigger className="group flex w-full items-center gap-2 px-2.5 py-1.5 text-left">
        <span
          className={cn(
            "inline-flex size-5 shrink-0 items-center justify-center rounded-md",
            part.status === "running" && "bg-brand/15 text-brand",
            part.status === "success" && "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
            part.status === "error" && "bg-destructive/15 text-destructive",
            part.status === "stopped" && "bg-muted text-muted-foreground",
          )}
        >
          {part.status === "running" ? (
            <Loader2Icon className="size-3 animate-spin" />
          ) : part.status === "success" ? (
            <CheckIcon className="size-3" />
          ) : part.status === "stopped" ? (
            <SquareIcon className="size-2.5 fill-current" />
          ) : (
            <XIcon className="size-3" />
          )}
        </span>
        <ToolIcon toolId={toolIdForName(part.toolName, part.toolNodeId)} className="size-3.5 text-amber-600 dark:text-amber-400" />
        <code className="font-mono font-medium">{part.toolName}</code>
        {part.server && (
          <span className="inline-flex items-center gap-0.5 rounded bg-muted px-1 text-[10px] text-muted-foreground" title="Runs on Anthropic's servers">
            <CloudIcon className="size-2.5" /> server
          </span>
        )}
        <span className="text-muted-foreground">
          {part.status === "running" ? "running…" : part.status === "error" ? "failed" : part.status === "stopped" ? "stopped" : "done"}
        </span>
        {part.durationMs !== undefined && <span className="text-muted-foreground"> {formatDuration(part.durationMs)}</span>}
        <ChevronRightIcon className="ml-auto size-3.5 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent className="grid gap-2 border-t px-2.5 py-2">
        <JsonBlock label="Input" value={part.input} />
        {(part.status === "success" || part.status === "error") && (
          <JsonBlock label={part.status === "error" ? "Error" : "Output"} value={part.output ?? null} />
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
