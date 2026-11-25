"use client";

import {
  BotIcon,
  ChartColumnIcon,
  CornerDownLeftIcon,
  FolderIcon,
  HourglassIcon,
  KeyRoundIcon,
  LayersIcon,
  LayoutGridIcon,
  LogOutIcon,
  MessageSquareIcon,
  MessageSquarePlusIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  Table2Icon,
  VariableIcon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { createAgent } from "@/lib/actions/agents";
import { createStandaloneAgent } from "@/lib/actions/agents-studio";
import { getPaletteData, type PaletteData, type PaletteItem } from "@/lib/actions/palette";
import { signOut } from "@/lib/auth-client";
import { useBillingUser } from "@/lib/billing-store";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The command palette ("Command bar"), cloned from n8n's by click-study
 * (2026-11-25): opens from the sidebar search icon or Ctrl/Cmd+K, ~780px
 * centered modal, tabs All / Workflows / Agents / Projects / Credentials /
 * Data Tables / Actions, grouped rows, live search with the match bolded,
 * ←/→ switch tabs, ↑/↓ move (no wrap), Enter opens, Ctrl+Enter opens a
 * link in a new tab, Esc closes. n8n's Help section links to n8n's own
 * site, so it is omitted; everything else maps to a real place here.
 */

type TabId = "all" | "workflows" | "agents" | "projects" | "credentials" | "datatables" | "actions";

const TABS: { id: TabId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "workflows", label: "Workflows" },
  { id: "agents", label: "Agents" },
  { id: "projects", label: "Projects" },
  { id: "credentials", label: "Credentials" },
  { id: "datatables", label: "Data Tables" },
  { id: "actions", label: "Actions" },
];

interface Row {
  key: string;
  section: string;
  label: string;
  icon: ReactNode;
  chip?: string;
  time?: string;
  /** Present on rows that are plain links (enables Ctrl+Enter). */
  href?: string;
  run: () => void | Promise<void>;
}

const iconCls = "size-4 shrink-0 text-muted-foreground";

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  if (!q) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q);
  if (idx < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <span className="font-semibold">{text.slice(idx, idx + q.length)}</span>
      {text.slice(idx + q.length)}
    </>
  );
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<TabId>("all");
  const [selected, setSelected] = useState(0);
  const [data, setData] = useState<PaletteData | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const openPalette = useCallback(() => {
    setQuery("");
    setTab("all");
    setSelected(0);
    setOpen(true);
    getPaletteData()
      .then(setData)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) setOpen(false);
        else openPalette();
      }
    };
    const onCustom = () => openPalette();
    window.addEventListener("keydown", onKey);
    window.addEventListener("builderai:open-palette", onCustom);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("builderai:open-palette", onCustom);
    };
  }, [open, openPalette]);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open ]);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router],
  );

  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    const match = (label: string) => !q || label.toLowerCase().includes(q);

    const workflowRow = (w: PaletteItem, section: string, withTime: boolean): Row => ({
      key: `wf-${w.id}`,
      section,
      label: w.name,
      icon: <WorkflowIcon className={iconCls} />,
      chip: w.space,
      time: withTime && !q ? formatRelative(w.updatedAt) : undefined,
      href: `/agents/${w.id}`,
      run: () => go(`/agents/${w.id}`),
    });
    const agentRow = (a: PaletteItem, section: string, withTime: boolean): Row => ({
      key: `ag-${a.id}`,
      section,
      label: a.name,
      icon: <BotIcon className={iconCls} />,
      chip: a.space,
      time: withTime && !q ? formatRelative(a.updatedAt) : undefined,
      href: `/agents/${a.id}/studio`,
      run: () => go(`/agents/${a.id}/studio`),
    });

    const createWorkflow: Row = {
      key: "create-workflow",
      section: "Workflows",
      label: "Create workflow in Personal",
      icon: <PlusIcon className={iconCls} />,
      run: async () => {
        setOpen(false);
        const result = await createAgent({ name: "Untitled workflow", projectId: null });
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        router.push(`/agents/${result.data.id}`);
      },
    };
    const createAgentRow: Row = {
      key: "create-agent",
      section: "Agents",
      label: "Create agent in Personal",
      icon: <PlusIcon className={iconCls} />,
      run: async () => {
        setOpen(false);
        const result = await createStandaloneAgent(null);
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        router.push(`/agents/${result.data.id}/studio`);
      },
    };
    const createCredential: Row = {
      key: "create-credential",
      section: "Credentials",
      label: "Create credential in Personal",
      icon: <PlusIcon className={iconCls} />,
      run: () => go("/dashboard/credentials?create=1"),
    };
    const createDataTable: Row = {
      key: "create-datatable",
      section: "Data Tables",
      label: "Create data table in Personal",
      icon: <PlusIcon className={iconCls} />,
      run: () => go("/dashboard/datatables?new=1"),
    };

    const actionSections: Row[] = [
      {
        key: "act-assistant",
        section: "Assistant",
        label: "Open assistant",
        icon: <SparklesIcon className={iconCls} />,
        href: "/build",
        run: () => go("/build"),
      },
      {
        key: "act-new-conversation",
        section: "Assistant",
        label: "New conversation",
        icon: <MessageSquarePlusIcon className={iconCls} />,
        href: "/build",
        run: () => go("/build"),
      },
      {
        key: "act-open-conversation",
        section: "Assistant",
        label: "Open conversation",
        icon: <MessageSquareIcon className={iconCls} />,
        href: "/build/history",
        run: () => go("/build/history"),
      },
      createWorkflow,
      createAgentRow,
      createCredential,
      createDataTable,
      {
        key: "act-executions",
        section: "Executions",
        label: "Open executions",
        icon: <HourglassIcon className={iconCls} />,
        href: "/executions",
        run: () => go("/executions"),
      },
      {
        key: "nav-templates",
        section: "Navigation",
        label: "Templates",
        icon: <LayoutGridIcon className={iconCls} />,
        href: "/templates",
        run: () => go("/templates"),
      },
      {
        key: "nav-variables",
        section: "Navigation",
        label: "Variables",
        icon: <VariableIcon className={iconCls} />,
        href: "/dashboard/variables",
        run: () => go("/dashboard/variables"),
      },
      {
        key: "nav-insights",
        section: "Navigation",
        label: "Insights",
        icon: <ChartColumnIcon className={iconCls} />,
        href: "/insights",
        run: () => go("/insights"),
      },
      {
        key: "nav-settings",
        section: "Navigation",
        label: "Settings",
        icon: <SettingsIcon className={iconCls} />,
        href: "/settings",
        run: () => go("/settings"),
      },
      {
        key: "nav-signout",
        section: "Navigation",
        label: "Sign out",
        icon: <LogOutIcon className={iconCls} />,
        run: async () => {
          setOpen(false);
          await signOut();
          useBillingUser.getState().setUser(null, "free");
          router.push("/sign-in");
          router.refresh();
        },
      },
    ];

    const projectRows: Row[] = [
      ...data.projects.map((p) => ({
        key: `pr-${p.id}`,
        section: "Projects",
        label: p.name,
        icon: <LayersIcon className={iconCls} />,
        href: `/projects/${p.id}`,
        run: () => go(`/projects/${p.id}`),
      })),
      {
        key: "pr-personal",
        section: "Projects",
        label: "Personal",
        icon: <FolderIcon className={iconCls} />,
        href: "/personal",
        run: () => go("/personal"),
      },
    ];
    const credentialRows: Row[] = data.credentials.map((c) => ({
      key: `cr-${c.id}`,
      section: "Credentials",
      label: c.name,
      icon: <KeyRoundIcon className={iconCls} />,
      chip: c.space,
      href: "/dashboard/credentials",
      run: () => go("/dashboard/credentials"),
    }));
    const dataTableRows: Row[] = data.dataTables.map((t) => ({
      key: `dt-${t.id}`,
      section: "Data Tables",
      label: t.name,
      icon: <Table2Icon className={iconCls} />,
      chip: t.space,
      time: !q ? formatRelative(t.updatedAt) : undefined,
      href: `/dashboard/datatables/${t.id}`,
      run: () => go(`/dashboard/datatables/${t.id}`),
    }));

    let out: Row[] = [];
    if (tab === "workflows") {
      out = [
        ...(!q ? [createWorkflow] : []),
        ...data.workflows.filter((w) => match(w.name)).map((w) => workflowRow(w, "Workflows", true)),
      ];
    } else if (tab === "agents") {
      out = [
        ...(!q ? [createAgentRow] : []),
        ...data.agents.filter((a) => match(a.name)).map((a) => agentRow(a, "Agents", true)),
      ];
    } else if (tab === "projects") {
      out = projectRows.filter((r) => match(r.label));
    } else if (tab === "credentials") {
      out = [...(!q ? [createCredential] : []), ...credentialRows.filter((r) => match(r.label))];
    } else if (tab === "datatables") {
      out = [...(!q ? [createDataTable] : []), ...dataTableRows.filter((r) => match(r.label))];
    } else if (tab === "actions") {
      out = actionSections.filter((r) => match(r.label));
    } else if (!q) {
      // All, empty query: Recent + the action sections (n8n's shape).
      const recent: Row[] = data.recent.map((r) =>
        r.kind === "agent"
          ? { ...agentRow(r, "Recent", false), key: `recent-${r.id}`, chip: undefined, time: undefined }
          : { ...workflowRow(r, "Recent", false), key: `recent-${r.id}`, chip: undefined, time: undefined },
      );
      out = [...recent, ...actionSections];
    } else {
      // All, searching: matching items grouped by type, then matching actions.
      out = [
        ...data.workflows.filter((w) => match(w.name)).map((w) => workflowRow(w, "Workflows", false)),
        ...data.agents.filter((a) => match(a.name)).map((a) => agentRow(a, "Agents", false)),
        ...projectRows.filter((r) => match(r.label)),
        ...credentialRows.filter((r) => match(r.label)),
        ...dataTableRows.filter((r) => match(r.label)),
        ...actionSections.filter((r) => match(r.label)),
      ];
    }
    return out;
  }, [data, query, tab, go, router]);

  useEffect(() => {
    setSelected(0);
  }, [query, tab]);

  useEffect(() => {
    if (selected >= rows.length) setSelected(Math.max(0, rows.length - 1));
  }, [rows, selected]);

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-row="${selected}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  if (!open) return null;

  const activate = (row: Row | undefined, newTab: boolean) => {
    if (!row) return;
    if (newTab && row.href) {
      window.open(row.href, "_blank");
      return;
    }
    void row.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => Math.min(s + 1, rows.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => Math.max(s - 1, 0));
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const idx = TABS.findIndex((t) => t.id === tab);
      const next =
        e.key === "ArrowRight"
          ? (idx + 1) % TABS.length
          : (idx - 1 + TABS.length) % TABS.length;
      setTab(TABS[next].id);
    } else if (e.key === "Enter") {
      e.preventDefault();
      activate(rows[selected], e.ctrlKey || e.metaKey);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  const sections: { name: string; rows: Row[] }[] = [];
  for (const row of rows) {
    const last = sections[sections.length - 1];
    if (last && last.name === row.section) last.rows.push(row);
    else sections.push({ name: row.section, rows: [row] });
  }
  const flatIndex = new Map(rows.map((r, i) => [r.key, i]));
  const selectedRow = rows[selected];
  const tabLabel = TABS.find((t) => t.id === tab)?.label ?? "";

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center bg-black/40 pt-[8vh] backdrop-blur-[2px]"
      onClick={() => setOpen(false)}
      onKeyDown={onKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label="Command bar"
    >
      <div
        className="flex max-h-[80vh] w-[min(780px,94vw)] flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b px-4">
          <SearchIcon className="size-5 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search..."
            className="h-13 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
            aria-label="Type a command or search"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1 px-3 pt-2.5 pb-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "rounded-full px-3 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground",
                tab === t.id && "bg-muted font-medium text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div ref={listRef} className="min-h-40 flex-1 overflow-y-auto px-2 pb-2">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-sm text-muted-foreground">
              <span>{tab === "all" || tab === "actions" ? "No results" : `No results in ${tabLabel}`}</span>
              {tab !== "all" && tab !== "actions" && (
                <button
                  type="button"
                  onClick={() => setTab("all")}
                  className="rounded-full border px-3.5 py-1.5 text-sm font-medium text-foreground hover:bg-muted"
                >
                  Search all
                </button>
              )}
            </div>
          ) : (
            sections.map((section) => (
              <div key={section.name}>
                <p className="px-3 pt-3 pb-1 text-xs font-medium text-muted-foreground">
                  {section.name}
                </p>
                {section.rows.map((row) => {
                  const idx = flatIndex.get(row.key) ?? 0;
                  const isSelected = idx === selected;
                  return (
                    <button
                      key={row.key}
                      type="button"
                      data-row={idx}
                      onMouseEnter={() => setSelected(idx)}
                      onClick={() => activate(row, false)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm",
                        isSelected && "bg-muted",
                      )}
                    >
                      {row.icon}
                      <span className="min-w-0 flex-1 truncate">
                        <Highlight text={row.label} query={query} />
                      </span>
                      {row.chip && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          <FolderIcon className="size-3" />
                          {row.chip}
                        </span>
                      )}
                      {row.time && (
                        <span className="shrink-0 text-xs text-muted-foreground">{row.time}</span>
                      )}
                      {isSelected && (
                        <CornerDownLeftIcon className="size-3.5 shrink-0 text-muted-foreground" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center gap-5 border-t px-4 py-2.5 text-xs text-muted-foreground">
          <span>
            Close <kbd className="rounded border bg-muted px-1 font-sans">Esc</kbd>
          </span>
          <span>
            Change type{" "}
            <kbd className="rounded border bg-muted px-1 font-sans">←</kbd>{" "}
            <kbd className="rounded border bg-muted px-1 font-sans">→</kbd>
          </span>
          {selectedRow?.href && (
            <span>
              Open in new tab{" "}
              <kbd className="rounded border bg-muted px-1 font-sans">Ctrl</kbd>{" "}
              <kbd className="rounded border bg-muted px-1 font-sans">⏎</kbd>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
