"use client";

import {
  ChartColumnIcon,
  ChevronRightIcon,
  CircleHelpIcon,
  CloudIcon,
  FolderIcon,
  HistoryIcon,
  HomeIcon,
  LayoutGridIcon,
  PanelLeftIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { confirmLeave } from "@/components/builder/unsaved-changes";
import { useMeasuredMinWidth } from "@/lib/use-min-width";
import { cn } from "@/lib/utils";

const MAIN: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/assistant", label: "Assistant", icon: SparklesIcon },
  { href: "/dashboard", label: "Overview", icon: HomeIcon },
  { href: "/personal", label: "Personal", icon: FolderIcon },
];

/** Items without an `href` aren't built yet: they render as disabled "Soon" rows. */
const FOOT: { href?: string; label: string; icon: LucideIcon; chevron?: boolean }[] = [
  { label: "Cloud console", icon: CloudIcon },
  { href: "/templates", label: "Templates", icon: LayoutGridIcon },
  { href: "/executions", label: "Executions", icon: HistoryIcon },
  { href: "/insights", label: "Insights", icon: ChartColumnIcon },
  { href: "/contact", label: "Help", icon: CircleHelpIcon, chevron: true },
  { label: "Settings", icon: SettingsIcon },
];

const EASE = "duration-300 ease-out motion-reduce:transition-none";

function isCurrent(pathname: string, href: string, chatId: string | null) {
  if (href === "/assistant") return pathname === "/assistant" && !chatId;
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
  const chatId = search.get("chat");

  // Already on the Assistant with no chat open: a click focuses the message
  // box (the Assistant screen listens for this event) instead of navigating.
  function focusAssistant(event: React.MouseEvent) {
    if (pathname === "/assistant" && !chatId) {
      event.preventDefault();
      window.dispatchEvent(new Event("Assistant Focus"));
    }
  }

  return (
    <>
      {overlay && (
        <button type="button" className="fixed inset-0 z-30 bg-black/40" aria-label="Close sidebar" onClick={() => setCollapsed(true)} />
      )}
      <aside
        data-state={state}
        className={cn(
          "group/sidebar flex w-16 shrink-0 flex-col overflow-hidden border-r border-sidebar-border bg-sidebar px-2 text-sidebar-foreground transition-[width] data-[state=open]:px-3 lg:data-[state=auto]:w-60 lg:data-[state=auto]:px-3",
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
            <Link
              href="/dashboard"
              onNavigate={confirmLeave}
              tabIndex={collapsed ? -1 : 0}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-sidebar-accent"
              aria-label="Agents"
            >
              <PlusIcon className="size-[18px]" />
            </Link>
            <span className="inline-flex size-8 shrink-0 items-center justify-center text-muted-foreground">
              <SearchIcon className="size-[18px]" />
            </span>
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
        <nav className="mt-2 grid gap-0.5">
          {MAIN.map((item) => (
            <Row key={item.href} item={item} pathname={pathname} chatId={chatId} onClick={item.href === "/assistant" ? focusAssistant : undefined} />
          ))}
        </nav>
        <nav className="mt-auto grid gap-0.5">
          {FOOT.map((item) => (
            <Row key={item.label} item={item} pathname={pathname} chatId={chatId} />
          ))}
        </nav>
      </aside>
    </>
  );
}

function Row({
  item,
  pathname,
  chatId,
  onClick,
}: {
  item: { href?: string; label: string; icon: LucideIcon; chevron?: boolean };
  pathname: string;
  chatId: string | null;
  onClick?: (event: React.MouseEvent) => void;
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
      {!item.href && (
        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase sidebar-closed:hidden">
          Soon
        </span>
      )}
      {item.chevron && <ChevronRightIcon className="size-4 shrink-0 sidebar-closed:hidden" />}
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
      onClick={onClick}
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
