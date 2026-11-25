"use client";

import { ArrowUpIcon, BotIcon, HistoryIcon, Loader2Icon, MessageSquarePlusIcon, SquareIcon, Trash2Icon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { actionErrorMessage } from "@/components/dashboard/action-errors";
import { getPendingApprovalForConversation, type PendingApprovalSummary } from "@/lib/actions/approvals";
import { getChatEnabled } from "@/lib/actions/preferences";
import { type ConversationSummary, deleteConversation, listConversations } from "@/lib/actions/conversations";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ApprovalCard } from "./approval-card";
import { ChatMessage } from "./chat-message";
import { RUN_FINISHED_EVENT, type AgentChat, type RunFinishedDetail } from "./use-agent-chat";

interface ChatPanelProps {
  agentId: string;
  chat: AgentChat;
  welcomeMessage: string;
  /** Whether the current canvas has blocking errors */
  blockingError: string | null;
  toolIdForName: (name: string, nodeId: string | null) => string;
  /** Flat conversation column, matching the assistant thread. */
  plain?: boolean;
  /** Plain layout only: label of the slim header that holds the chat controls. */
  title?: string;
}

function HistoryMenu({ agentId, chat }: { agentId: string; chat: AgentChat }) {
  const [items, setItems] = useState<ConversationSummary[] | null>(null);

  const refresh = useCallback(async () => {
    try {
      setItems(await listConversations(agentId));
    } catch (error) {
      setItems([]);
      toast.error("Could not load history", { description: actionErrorMessage(error) });
    }
  }, [agentId]);

  return (
    <DropdownMenu onOpenChange={(open) => open && refresh()}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Conversation history">
              <HistoryIcon />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>History</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>Recent conversations</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {items === null ? (
          <div className="flex justify-center py-4">
            <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <p className="px-2 py-3 text-center text-xs text-muted-foreground">No saved
          conversations yet.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            {items.map((c) => (
              <DropdownMenuItem
                key={c.id}
                onSelect={() => chat.loadConversation(c.id)}
                className={cn("group gap-2", c.id === chat.conversationId && "bg-muted")}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{c.title}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {formatRelative(c.updatedAt)} · {c.messageCount} messages
                  </div>
                <button
                  type="button"
                  className="rounded p-1 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive focus-visible:opacity-100"
                  aria-label={`Delete conversation ${c.title}`}
                  onClick={async (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    try {
                      await deleteConversation(c.id);
                    } catch (error) {
                      toast.error("Could not delete the conversation", { description: actionErrorMessage(error) });
                      return;
                    }
                    if (c.id === chat.conversationId) chat.reset();
                    setItems((all) => all?.filter((x) => x.id !== c.id) ?? null);
                    toast.success("Conversation deleted");
                  }}
                >
                  <Trash2Icon className="size-3.5" />
                </button>
                </div>
              </DropdownMenuItem>
            ))}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
/**
 * The inline Approve/Reject card (item 10): when a run in this conversation
 * pauses at a Human Approval step, the pending approval appears here, under
 * the messages. It is re-checked whenever a run finishes in this
 * conversation and whenever the conversation changes, so it also survives
 * a page reload; deciding reloads the messages (the continuation lands as
 * a normal reply) and re-checks for a chained approval.
 */
function PendingApprovalCard({ chat }: { chat: AgentChat }) {
  const conversationId = chat.conversationId;
  const [pending, setPending] = useState<PendingApprovalSummary | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!conversationId) {
      setPending(null);
      return;
    }
    let live = true;
    getPendingApprovalForConversation(conversationId)
      .then((row) => {
        if (live) setPending(row);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [conversationId, refreshKey]);

  useEffect(() => {
    const onFinished = (event: Event) => {
      const detail = (event as CustomEvent<RunFinishedDetail>).detail;
      if (detail?.conversationId && detail.conversationId === conversationId) {
        setRefreshKey((k) => k + 1);
      }
    };
    window.addEventListener(RUN_FINISHED_EVENT, onFinished);
    return () => window.removeEventListener(RUN_FINISHED_EVENT, onFinished);
  }, [conversationId]);

  if (!conversationId || !pending) return null;
  return (
    <div className="shrink-0 px-3 pb-2">
      <ApprovalCard
        key={pending.id}
        approvalId={pending.id}
        agentName={pending.agentName}
        nodeLabel={pending.nodeLabel}
        question={pending.question}
        previewText={pending.previewText}
        onDecided={async () => {
          await chat.loadConversation(conversationId);
          setRefreshKey((k) => k + 1);
        }}
      />
    </div>
  );
}

/** History and "New chat": shown in both header styles. */
function ChatControls({ agentId, chat }: { agentId: string; chat: AgentChat }) {
  return (
    <>
      <HistoryMenu agentId={agentId} chat={chat} />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={chat.reset}
            disabled={chat.messages.length === 0 && !chat.conversationId}
            aria-label="New chat"
          >
            <MessageSquarePlusIcon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>New chat (clears this conversation and its memory)</TooltipContent>
      </Tooltip>
    </>
  );
}

export function ChatPanel({ agentId, chat, welcomeMessage, blockingError, toolIdForName,
  plain = false, title }: ChatPanelProps) {
  // Settings → Chat: when chat is off, the test chat shows an off state.
  const [chatEnabled, setChatEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    getChatEnabled()
      .then((on) => {
        if (live) setChatEnabled(on);
      })
      .catch(() => {
        if (live) setChatEnabled(true);
      });
    return () => {
      live = false;
    };
  }, []);
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll while streaming, unless the user scrolled up to read.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [chat.messages]);

  function submit() {
    if (!draft.trim() || chat.isRunning) return;
    if (blockingError) {
      toast.error(blockingError);
      return;
    }
    stickToBottom.current = true;
    chat.send(draft);
    setDraft("");
  }

  if (chatEnabled === false) {
    return (
      <div className="flex h-full min-h-0 flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-sm font-medium">Chat is turned off</p>
        <p className="max-w-xs text-sm text-muted-foreground">
          The test chat is hidden while Chat is off. Turn it back on in Settings → Chat.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {plain ? (
        <div className="flex h-12 shrink-0 items-center gap-1 border-b pr-2 pl-4">
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{title ?? "Test chat"}</span>
          <ChatControls agentId={agentId} chat={chat} />
        </div>
      ) : (
        <div className="flex items-center gap-1 border-b px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">Test chat</div>
            <div className="truncate text-[11px] text-muted-foreground">
              {chat.conversationId ? "Conversation saved to history" : "Runs your current canvas, including unsaved edits"}
            </div>
          </div>
          <ChatControls agentId={agentId} chat={chat} />
        </div>
      )}

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-4"
      >
        {chat.isLoadingHistory ? (
          <div className="flex h-full items-center justify-center">
            <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : chat.messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-brand/10 text-brand">
              <BotIcon className="size-5" />
            </span>
            <p className="mt-3 text-sm font-medium">{welcomeMessage || "Say hi to your agent"}</p>
            <p className="mt-1 max-w-64 text-xs text-muted-foreground">
              Watch the canvas while it runs. Each node lights up as it executes, and tool calls appear inline.
            </p>
          </div>
        ) : (
          <div className="grid gap-5">
            {chat.messages.map((m) => (
              <ChatMessage key={m.id} message={m} toolIdForName={toolIdForName} layout={plain ? "thread" : "bubble"} />
            ))}
          </div>
        )}
      </div>

      <PendingApprovalCard chat={chat} />

        <form
          className={plain ? "px-4 pt-2 pb-4" : "border-t p-3"}
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className={cn("relative rounded-xl border bg-background", plain ? "rounded-2xl dark:border-white/10 dark:bg-[#1c1c1c]" : "focus-within:ring-2 focus-within:ring-brand/30")}>
            <Textarea
              ref={textareaRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
              rows={2}
              maxLength={20000}
              placeholder={plain ? "Ask anything…" : "Message your agent… (Shift+Enter for a new line)"}
              className="max-h-48 min-h-16 resize-none border-0 pr-12 shadow-none focus-visible:ring-0"
              aria-label="Message"
            />
            {chat.isRunning ? (
              <Button type="button" size="icon-sm" variant="secondary" className="absolute right-2 bottom-2 rounded-full" onClick={chat.stop} aria-label="Stop">
                <SquareIcon className="fill-current" />
              </Button>
            ) : (
              <Button type="submit" size="icon-sm" className={cn("absolute right-2 bottom-2 rounded-full", plain && "bg-brand text-brand-foreground hover:bg-brand/90")} disabled={!draft.trim()} aria-label="Send">
                <ArrowUpIcon />
              </Button>
            )}
          </div>
          {plain && <p className="mt-2 text-center text-[11px] text-muted-foreground">Preview version. AI can make mistakes; always verify responses.</p>}
        </form>
    </div>
  );
}
