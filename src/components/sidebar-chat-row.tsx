"use client";

import { MoreHorizontalIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { confirmLeave } from "@/components/builder/unsaved-changes";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteBuilderChat, renameBuilderChat } from "@/lib/actions/build-chat";
import { cn } from "@/lib/utils";

/** One recent build chat in the sidebar, with Rename / Delete. The ⋯ button
 * is ALWAYS visible — a hover-only button can never be tapped on a phone.
 * Delete asks twice inside the menu (first tap arms it, second deletes). */
export function SidebarChatRow({ chat }: { chat: { id: string; title: string } }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const [title, setTitle] = useState(chat.title);
  useEffect(() => setTitle(chat.title), [chat.title]);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState("");
  const [confirming, setConfirming] = useState(false);
  const renameFocused = useRef(false);
  const focusRenameInput = useCallback((el: HTMLInputElement | null) => {
      if (el) setTimeout(() => { el.focus(); el.select(); }, 60);
    }, []);
  const current = pathname === "/build" && search.get("c") === chat.id;

  async function saveRename() {
    const next = draft.trim();
    setRenaming(false);
    if (!next || next === title) return;
    const result = await renameBuilderChat({ chatId: chat.id, title: next });
    if (result.ok) {
      setTitle(next);
      window.dispatchEvent(new Event("builderai:sidebar-refresh"));
    } else {
      toast.error("Could not rename", { description: result.error });
    }
  }

  async function remove() {
    const result = await deleteBuilderChat(chat.id);
    if (!result.ok) {
      toast.error("Could not delete", { description: result.error });
      return;
    }
    window.dispatchEvent(new Event("builderai:sidebar-refresh"));
    if (current) router.push("/build");
  }

  if (renaming) {
    return (
      <div className="flex h-9 items-center px-1">
        <input
          ref={focusRenameInput}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={() => { renameFocused.current = true; }}
          onBlur={() => { if (renameFocused.current) { renameFocused.current = false; void saveRename(); } }}
          onKeyDown={(e) => {
            if (e.key === "Enter") void saveRename();
            if (e.key === "Escape") setRenaming(false);
          }}
          aria-label="Rename conversation"
          className="h-8 w-full min-w-0 rounded-md border bg-background px-2 text-sm outline-none"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex h-9 items-center gap-0.5 rounded-md px-1 text-sm hover:bg-sidebar-accent",
        current && "bg-sidebar-accent",
      )}
    >
      <Link
        href={`/build?c=${chat.id}`}
        title={title}
        aria-current={current ? "page" : undefined}
        onNavigate={confirmLeave}
        className="flex min-w-0 flex-1 items-center gap-0.5"
      >
        <span className="inline-flex size-8 shrink-0 items-center justify-center">
          <SparklesIcon className="size-[18px]" />
        </span>
        <span className="flex-1 truncate sidebar-closed:w-0 sidebar-closed:flex-none sidebar-closed:opacity-0">
          {title}
        </span>
      </Link>
      <DropdownMenu onOpenChange={(open) => { if (!open) setConfirming(false); }}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Chat actions"
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-background/70 sidebar-closed:hidden"
          >
            <MoreHorizontalIcon className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onCloseAutoFocus={(e) => e.preventDefault()}>
          <DropdownMenuItem
            onClick={() => {
              renameFocused.current = false;
              setDraft(title);
              setRenaming(true);
            }}
          >
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={(e) => {
              e.preventDefault();
              if (confirming) void remove();
              else setConfirming(true);
            }}
          >
            {confirming ? "Tap again to delete" : "Delete"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
