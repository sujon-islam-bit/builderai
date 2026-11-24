"use client";

import { AlertTriangleIcon, BotIcon, BrainIcon, ChevronRightIcon, CornerDownRightIcon, InfoIcon, OctagonXIcon } from "lucide-react";
import { memo } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatTokens } from "@/lib/format";
import type { ChatPart } from "@/lib/runtime/transcript";
import { cn } from "@/lib/utils";
import { Markdown } from "./markdown";
import { ToolCallCard } from "./tool-call-card";
import type { ChatMessage as ChatMessageType } from "./use-agent-chat";

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1" aria-label="Agent is working">
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}

function ThinkingBlock({ text, streaming }: { text: string; streaming: boolean }) {
  return (
    <Collapsible defaultOpen={streaming} className="rounded-lg border border-dashed text-xs">
      <CollapsibleTrigger className="group flex w-full items-center gap-1.5 px-2.5 py-1.5 text-muted-foreground">
        <BrainIcon className="size-3.5" /> Reasoning
        <ChevronRightIcon className="ml-auto size-3.5 transition-transform group-data-[state=open]:rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t px-2.5 py-2 leading-relaxed whitespace-pre-wrap text-muted-foreground">
        {text}
      </CollapsibleContent>
    </Collapsible>
  );
}

function Part({
  part,
  streaming,
  showAgentHeaders,
  toolIdForName,
}: {
  part: ChatPart;
  streaming: boolean;
  showAgentHeaders: boolean;
  toolIdForName: (name: string, nodeId: string | null) => string;
}) {
  switch (part.kind) {
    case "agent":
      return showAgentHeaders ? (
        <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-brand">
          <BotIcon className="size-3.5" /> {part.label}
        </div>
      ) : null;
    case "text":
      return part.text ? <Markdown>{part.text}</Markdown> : null;
    case "thinking":
      return <ThinkingBlock text={part.text} streaming={streaming} />;
    case "tool":
      return <ToolCallCard part={part} toolIdForName={toolIdForName} />;
    case "route":
      return (
        <div className="flex items-start gap-1.5 rounded-lg bg-sky-500/10 px-2.5 py-1.5 text-xs text-sky-700 dark:text-sky-300">
          <CornerDownRightIcon className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Routed to <strong>{part.routeLabel}</strong>
            {part.reason && <span className="text-sky-700/80 dark:text-sky-300/80"> · {part.reason}</span>}
          </span>
        </div>
      );
    case "notice":
      return (
        <div
          className={cn(
            "flex items-start gap-1.5 text-xs",
            part.level === "warning" ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground",
          )}
        >
          {part.level === "warning" ? <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" /> : <InfoIcon className="mt-0.5 size-3.5 shrink-0" />}
          {part.message}
        </div>
      );
    case "error":
      return (
        <div role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <OctagonXIcon className="mt-0.5 size-3.5 shrink-0" />
          <span className="whitespace-pre-wrap">{part.message}</span>
        </div>
      );
  }
}

export const ChatMessage = memo(function ChatMessage({
  message,
  toolIdForName,
  layout = "bubble",
}: {
  message: ChatMessageType;
  toolIdForName: (name: string, nodeId: string | null) => string;
  /** `thread` is the assistant page: a full-width note, then the reply underneath. */
  layout?: "bubble" | "thread";
}) {
  if (message.role === "user") {
    if (layout === "thread") {
      return <div className="rounded-2xl bg-muted px-4 py-3 text-sm whitespace-pre-wrap">{message.content}</div>;
    }
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-sm whitespace-pre-wrap text-brand-foreground">
          {message.content}
        </div>
      </div>
    );
  }

  const parts = message.transcript?.parts ?? [];
  const streaming = message.status === "streaming";
  const agentCount = new Set(parts.filter((p) => p.kind === "agent").map((p) => (p as { nodeId: string }).nodeId)).size;
  const visible = parts.some((p) => p.kind !== "agent");
  const usage = message.transcript?.usage;

  return (
    <div className={cn("flex gap-2.5", layout === "thread" && "animate-in fade-in slide-in-from-bottom-2 duration-500")}>
      {layout !== "thread" && (
        <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
          <BotIcon className="size-4" />
        </span>
      )}
      <div className="grid min-w-0 flex-1 gap-2">
        {parts.map((part, i) => (
          <Part key={i} part={part} streaming={streaming} showAgentHeaders={agentCount > 1} toolIdForName={toolIdForName} />
        ))}
        {streaming && (!visible || parts.at(-1)?.kind === "tool" || parts.at(-1)?.kind === "route") && <TypingDots />}
        {!streaming && usage && usage.outputTokens > 0 && (
          <div className="text-[10px] text-muted-foreground/70">
            {formatTokens(usage.inputTokens)} in · {formatTokens(usage.outputTokens)} out tokens
          </div>
        )}
      </div>
    </div>
  );
});
