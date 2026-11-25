"use client";

import { MoreHorizontalIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteBuilderChat, renameBuilderChat } from "@/lib/actions/build-chat";
import type { BuildChatSummary } from "./build-chat";

function dateLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** The Chat history page's rows: sparkle + title, date label, Rename/Delete. */
export function BuildHistoryList({ chats: initial }: { chats: BuildChatSummary[] }) {
  const router = useRouter();
  const [chats, setChats] = useState(initial);
  const [search, setSearch] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const renameFocused = useRef(false);
  const focusRenameInput = useCallback((el: HTMLInputElement | null) => {
      if (el) setTimeout(() => { el.focus(); el.select(); }, 60);
    }, []);

  const visible = chats.filter((c) => c.title.toLowerCase().includes(search.toLowerCase()));

  async function saveRename(id: string) {
    const title = renameDraft.trim();
    setRenamingId(null);
    if (!title) return;
    const result = await renameBuilderChat({ chatId: id, title });
    if (result.ok) setChats((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
    else toast.error("Could not rename", { description: result.error });
  }

  async function remove(id: string) {
    const result = await deleteBuilderChat(id);
    if (!result.ok) {
      toast.error("Could not delete", { description: result.error });
      return;
    }
    setChats((prev) => prev.filter((c) => c.id !== id));
    router.refresh();
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Chat history</h1>
        <div className="ml-auto flex items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversations"
            className="h-9 w-52 max-w-[55vw] rounded-lg border bg-background px-3 text-sm outline-none focus:border-brand"
          />
          <Link href="/build" className="flex h-9 items-center rounded-full bg-foreground px-4 text-sm font-medium text-background hover:opacity-90">
            + New chat
          </Link>
        </div>
      </div>
      <div className="mt-4 divide-y">
        {visible.map((c) => (
          <div key={c.id} className="group flex h-[55px] items-center gap-3">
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
                className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm outline-none"
              />
            ) : (
              <Link href={`/build?c=${c.id}`} className="min-w-0 flex-1 truncate text-sm hover:underline">
                {c.title}
              </Link>
            )}
            <span className="shrink-0 text-[13px] text-muted-foreground">{dateLabel(c.updatedAt)}</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Conversation actions"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                >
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
                <DropdownMenuItem onClick={() => void remove(c.id)}>Delete</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
        {visible.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">No conversations found.</p>}
      </div>
    </div>
  );
}
