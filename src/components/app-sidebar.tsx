"use client";

import {
  ChartColumnIcon,
  ChevronDownIcon,
  FolderIcon,
  LayersIcon,
  InboxIcon,
  HomeIcon,
  LayoutGridIcon,
  CircleIcon,
  MessageSquarePlusIcon,
  PencilIcon,
  Trash2Icon,
  PanelLeftIcon,
  ScrollTextIcon,
  SearchIcon,
  SettingsIcon,
  ShieldIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { deleteConversation, listUserChats, renameConversation } from "@/lib/actions/conversations";
import { getSidebarInfo, type SidebarInfo } from "@/lib/actions/sidebar";
import { confirmLeave } from "@/components/builder/unsaved-changes";
import { CommandPalette } from "@/components/command-palette";
import { SidebarChatRow } from "@/components/sidebar-chat-row";
import { SidebarCreateMenu } from "@/components/sidebar-create-menu";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMeasuredMinWidth } from "@/lib/use-min-width";
import { cn } from "@/lib/utils";

/** Sidebar structure mirrors n8n's: New chat, Overview, Personal, Inbox,
 * Chats (recent assistant conversations), Projects, Templates, Insights,
 * Instance settings; Logs + user block at the bottom. One main chat (the
 * builder) — the Chats block lists ITS conversations, like n8n's sidebar. */
const NAV_TOP: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/dashboard", label: "Overview", icon: HomeIcon },
  { href: "/personal", label: "Personal", icon: FolderIcon },
  { href: "/inbox", label: "Inbox", icon: InboxIcon },
];

/** Items without an `href` aren't built yet: they render as disabled "Soon" rows. */
const NAV_BOTTOM: { href?: string; label: string; icon: LucideIcon }[] = [
  { href: "/templates", label: "Templates", icon: LayoutGridIcon },
  { href: "/insights", label: "Insights", icon: ChartColumnIcon },
  { href: "/settings", label: "Instance settings", icon: SettingsIcon },
];

const EASE = "duration-300 ease-out motion-reduce:transition-none";

function isCurrent(pathname: string, href: string, chatId: string | null) {
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/personal") return pathname === "/personal" || pathname.startsWith("/personal/");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppSidebar({ flush = false }: { flush?: boolean }) {
  const pathname = usePathname();
  const search = useSearchParams();
  // null until the browser has measured the viewport; until then CSS picks the layout.
  const wide = useMeasuredMinWidth(1024);
  const [collapsed, setCollapsed] = useState(false);
  // Collapse whenever the viewport becomes narrow. Adjusting state while rendering
  // (instead of in an effect) is React's pattern for reacting to a changed value:
  // https://react.dev/reference/react/useState#storing-information-from-previous-renders
  const [prevWide, setPrevWide] = useState(wide);
  if (wide !== prevWide) {
    setPrevWide(wide);
    if (wide === false) setCollapsed(true);
  }
  const overlay = wide === false && !collapsed;
  // "auto" (not measured yet): collapsed on small screens, open on large ones (see globals.css).
  const state = wide === null ? "auto" : collapsed ? "closed" : "open";
  const chatId = search.get("c");

  // The phone header's menu button asks the sidebar to open/close (below lg the
  // sidebar is a slide-in drawer, not a static rail).
  useEffect(() => {
    const onToggle = () => setCollapsed((value) => !value);
    window.addEventListener("builderai:toggle-sidebar", onToggle);
    return () => window.removeEventListener("builderai:toggle-sidebar", onToggle);
  }, []);

  // Navigating from the drawer closes it, so the page isn't left covered.
  // Query-only navigations count too (opening a chat from the Chats list
  // only changes ?c=, not the pathname).
  useEffect(() => {
    if (wide === false) setCollapsed(true);
  }, [pathname, search, wide]);

  const [info, setInfo] = useState<SidebarInfo | null>(null);
  useEffect(() => {
    let cancelled = false;
    getSidebarInfo()
      .then((row) => {
        if (!cancelled) setInfo(row);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  // Chat rows ask for a refetch after they rename/delete a chat.
  useEffect(() => {
    const onRefresh = () => {
      getSidebarInfo()
        .then((row) => setInfo(row))
        .catch(() => undefined);
    };
    window.addEventListener("builderai:sidebar-refresh", onRefresh);
    return () => window.removeEventListener("builderai:sidebar-refresh", onRefresh);
  }, []);

  return (
    <>
      {overlay && (
        <button type="button" className="fixed inset-0 z-30 bg-black/40" aria-label="Close sidebar" onClick={() => setCollapsed(true)} />
      )}
      <aside
        data-state={state}
        className={cn(
          "group/sidebar flex w-16 shrink-0 flex-col overflow-hidden border-r border-sidebar-border bg-sidebar px-2 text-sidebar-foreground transition-[width] data-[state=open]:px-3 max-lg:data-[state=auto]:hidden max-lg:data-[state=closed]:hidden lg:data-[state=auto]:w-60 lg:data-[state=auto]:px-3",
          wide && "data-[state=open]:w-60",
          overlay && "fixed inset-y-0 left-0 z-40 w-60 shadow-xl",
          EASE,
          flush || overlay ? "h-dvh" : "sticky top-14 h-[calc(100svh-3.5rem)]",
        )}
      >
        <div className="flex h-12 shrink-0 items-center gap-0.5">
          <div
            className={cn(
              "flex max-w-20 items-center gap-0.5 overflow-hidden transition-[max-width,opacity]",
              EASE,
              "sidebar-closed:pointer-events-none sidebar-closed:max-w-0 sidebar-closed:opacity-0",
            )}
          >
            <SidebarCreateMenu />
            <button
              type="button"
              title="Open command palette"
              aria-label="Open command palette"
              onClick={() => window.dispatchEvent(new Event("builderai:open-palette"))}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <SearchIcon className="size-[18px]" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "ml-auto inline-flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-sidebar-accent sidebar-closed:ml-0",
              EASE,
            )}
          >
            <PanelLeftIcon className={cn("size-[18px] transition-transform", EASE, "sidebar-closed:rotate-180")} />
          </button>
        </div>
        <Link
          href="/build"
          onNavigate={confirmLeave}
          className="mt-1 flex h-9 items-center gap-0.5 rounded-md bg-primary px-1 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          <span className="inline-flex size-8 shrink-0 items-center justify-center">
            <MessageSquarePlusIcon className="size-[18px]" />
          </span>
          <span className={cn("flex-1 truncate transition-all", EASE, "sidebar-closed:w-0 sidebar-closed:flex-none sidebar-closed:opacity-0")}>
            New chat
          </span>
        </Link>
        <nav className="mt-2 grid gap-0.5">
          {NAV_TOP.map((item) => (
            <Row
              key={item.href}
              item={item}
              pathname={pathname}
              chatId={chatId}
              badge={item.href === "/inbox" && info && info.pendingApprovals > 0 ? info.pendingApprovals : undefined}
            />
          ))}
        </nav>


        {info && info.recentChats.length > 0 && (
          <div className="mt-3 sidebar-closed:hidden">
            <div className="flex items-center justify-between px-2 pb-1">
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Chats</p>
              <Link href="/build/history" className="text-[11px] text-muted-foreground hover:text-foreground">
                View all
              </Link>
            </div>
            <nav className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
              {info.recentChats.map((chat) => (
                <SidebarChatRow key={chat.id} chat={chat} />
              ))}
            </nav>
          </div>
        )}

        {info && info.projects.length > 0 && (
          <div className="mt-3">
            <p className="px-2 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase sidebar-closed:hidden">
              Projects
            </p>
            <nav className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
              {info.projects.map((project) => (
                <Row
                  key={project.id}
                  item={{ href: `/projects/${project.id}`, label: project.name, icon: LayersIcon }}
                  pathname={pathname}
                  chatId={chatId}
                />
              ))}
            </nav>
          </div>
        )}

        <nav className="mt-auto grid gap-1">
          {NAV_BOTTOM.map((item) => (
            <Row key={item.label} item={item} pathname={pathname} chatId={chatId} />
          ))}
          {info && info.role !== "user" && (
            <Row item={{ href: "/admin", label: "Admin panel", icon: ShieldIcon }} pathname={pathname} chatId={chatId} />
          )}
          <Row item={{ href: "/executions", label: "Logs", icon: ScrollTextIcon }} pathname={pathname} chatId={chatId} />
        </nav>
        <div className="flex items-center gap-2 px-1 pt-2 pb-3 sidebar-closed:hidden">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
            {(info?.name ?? "A").slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{info?.name ?? "Account"}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {info ? `${info.creditsLeft} credits left` : "…"}
            </span>
          </span>
        </div>
      </aside>
      <CommandPalette />
    </>
  );
}

function Row({
  item,
  pathname,
  chatId,
  badge,
}: {
  item: { href?: string; label: string; icon: LucideIcon };
  pathname: string;
  chatId: string | null;
  badge?: number;
}) {
  const Icon = item.icon;
  const current = item.href ? isCurrent(pathname, item.href, chatId) : false;

  const content = (
    <>
      <span className="inline-flex size-8 shrink-0 items-center justify-center">
        <Icon className="size-[18px]" />
      </span>
      <span className={cn("flex-1 truncate transition-all", EASE, "sidebar-closed:w-0 sidebar-closed:flex-none sidebar-closed:opacity-0")}>
        {item.label}
      </span>
      {badge !== undefined && (
        <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground sidebar-closed:hidden">
          {badge}
        </span>
      )}
      {!item.href && (
        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase sidebar-closed:hidden">
          Soon
        </span>
      )}
    </>
  );

  if (!item.href) {
    return (
      <span
        role="link"
        aria-disabled="true"
        title="coming soon"
        className="flex h-9 cursor-not-allowed items-center gap-0.5 rounded-md px-1 text-sm opacity-60"
      >
        {content}
      </span>
    );
  }

  return (
    <Link
      href={item.href}
      title={item.label}
      aria-current={current ? "page" : undefined}
      onNavigate={confirmLeave}
      className={cn(
        "flex h-9 items-center gap-0.5 rounded-md px-1 text-sm hover:bg-sidebar-accent",
        current && "bg-sidebar-accent",
      )}
    >
      {content}
    </Link>
  );
}
