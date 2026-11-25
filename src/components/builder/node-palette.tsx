"use client";

import {
  AlignLeftIcon,
  ArchiveIcon,
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  BotIcon,
  FileDownIcon,
  FileUpIcon,
  ImageIcon,
  TableIcon,
  CalendarClockIcon,
  ChevronRightIcon,
  CircleDashedIcon,
  ClipboardListIcon,
  FlaskConicalIcon,
  GaugeIcon,
  CodeXmlIcon,
  GitForkIcon,
  MailIcon,
  MergeIcon,
  OctagonXIcon,
  PlayIcon,
  PlusIcon,
  RepeatIcon,
  ScanTextIcon,
  SearchIcon,
  SigmaIcon,
  ArrowDownWideNarrowIcon,
  BracesIcon,
  CopyXIcon,
  KeyRoundIcon,
  ListFilterIcon,
  ListTreeIcon,
  LockIcon,
  PilcrowIcon,
  SlidersHorizontalIcon,
  SplitIcon,
  SquareIcon,
  TagsIcon,
  TimerIcon,
  UserCheckIcon,
  WebhookIcon,
  WrenchIcon,
  XIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { NodeKind } from "@/lib/agents/schema";
import { TOOL_CATALOG } from "@/lib/tools/catalog";
import { cn } from "@/lib/utils";
import { DND_MIME, type PaletteItem } from "./flow-types";
import { NODE_ACCENTS } from "./nodes/base-node";
import { toolIcon } from "./tool-icons";

interface PaletteEntryDef {
  item: PaletteItem;
  label: string;
  description: string;
  icon: LucideIcon;
  accentKind: NodeKind;
}

interface Category {
  title: string;
  description: string;
  icon: LucideIcon;
  entries: PaletteEntryDef[];
}

const CATEGORIES: Category[] = [
  {
    title: "AI",
    description: "Build autonomous agents, summarize or classify",
    icon: BotIcon,
    entries: [
      { item: { kind: "agent" }, label: "Agent", description: "An AI step that thinks and replies", icon: BotIcon, accentKind: "agent" },
      { item: { kind: "router" }, label: "Router", description: "AI picks the path", icon: GitForkIcon, accentKind: "router" },
      { item: { kind: "classifier" }, label: "Text Classifier", description: "Classify your text into distinct categories", icon: TagsIcon, accentKind: "classifier" },
      { item: { kind: "extractor" }, label: "Information Extractor", description: "Extract information from text in a structured format", icon: ScanTextIcon, accentKind: "extractor" },
      { item: { kind: "summarizer" }, label: "Summarize Text", description: "Turn long text into a concise summary", icon: AlignLeftIcon, accentKind: "summarizer" },
    ],
  },
  {
    title: "Action in an app",
    description: "Do something in an app or service",
    icon: WrenchIcon,
    entries: [
      {
        item: { kind: "gmail" as NodeKind },
        label: "Gmail",
        description: "Send and read email in Gmail",
        icon: MailIcon,
        accentKind: "gmail" as NodeKind,
      },
      {
        item: { kind: "googlesheets" as NodeKind },
        label: "Google Sheets",
        description: "Read rows from a spreadsheet and add new rows",
        icon: TableIcon,
        accentKind: "googlesheets" as NodeKind,
      },
      ...TOOL_CATALOG.map((tool) => ({
        item: { kind: "tool" as NodeKind, toolId: tool.id },
        label: tool.label,
        description: tool.summary,
        icon: toolIcon(tool.id),
        accentKind: "tool" as NodeKind,
      })),
    ],
  },
  {
    title: "Data transformation",
    description: "Manipulate, filter or combine data",
    icon: SlidersHorizontalIcon,
    entries: [
      { item: { kind: "set" }, label: "Set", description: "Save values, rewrite the text", icon: SlidersHorizontalIcon, accentKind: "set" },
      { item: { kind: "aggregate" }, label: "Summarize", description: "Sum, count, max, etc. across items", icon: SigmaIcon, accentKind: "aggregate" },
      { item: { kind: "datetime" }, label: "Date & Time", description: "Now, reformat, add or subtract", icon: CalendarClockIcon, accentKind: "datetime" },
      { item: { kind: "filter" }, label: "Filter", description: "Keep items matching conditions", icon: ListFilterIcon, accentKind: "filter" },
      { item: { kind: "limit" }, label: "Limit", description: "Keep only the first or last items", icon: ListTreeIcon, accentKind: "limit" },
      { item: { kind: "dedupe" }, label: "Remove Duplicates", description: "Drop repeated items", icon: CopyXIcon, accentKind: "dedupe" },
      { item: { kind: "splitout" }, label: "Split Out", description: "One item per array element", icon: SplitIcon, accentKind: "splitout" },
      { item: { kind: "sort" }, label: "Sort", description: "Order items by a field", icon: ArrowDownWideNarrowIcon, accentKind: "sort" },
      { item: { kind: "renamekeys" }, label: "Rename Keys", description: "Rename fields in each item", icon: KeyRoundIcon, accentKind: "renamekeys" },
      { item: { kind: "html" }, label: "HTML", description: "Template, extract or build a table", icon: CodeXmlIcon, accentKind: "html" },
      { item: { kind: "markdown" }, label: "Markdown", description: "Convert Markdown and HTML", icon: PilcrowIcon, accentKind: "markdown" },
      { item: { kind: "xml" }, label: "XML", description: "Convert between XML and JSON", icon: BracesIcon, accentKind: "xml" },
      { item: { kind: "crypto" }, label: "Crypto", description: "Hash, sign-check, encrypt, generate", icon: LockIcon, accentKind: "crypto" },
      { item: { kind: "tofile" }, label: "Convert to File", description: "Turn items or text into a file (CSV, JSON, text…)", icon: FileDownIcon, accentKind: "tofile" },
      { item: { kind: "fromfile" }, label: "Extract from File", description: "Read a file back into items or text", icon: FileUpIcon, accentKind: "fromfile" },
      { item: { kind: "compression" }, label: "Compression", description: "Zip a file, or unzip one", icon: ArchiveIcon, accentKind: "compression" },
      { item: { kind: "editimage" }, label: "Edit Image", description: "Resize, crop, rotate or blur a picture", icon: ImageIcon, accentKind: "editimage" },
      { item: { kind: "datatable" }, label: "Data Table", description: "Read or write rows in your tables", icon: TableIcon, accentKind: "datatable" },
    ],
  },
  {
    title: "Flow",
    description: "Branch, merge or loop the workflow",
    icon: GitForkIcon,
    entries: [
      { item: { kind: "if" }, label: "If", description: "Two paths: true or false", icon: SplitIcon, accentKind: "if" },
      { item: { kind: "switch" }, label: "Switch", description: "Many paths, picked by rules", icon: ArrowLeftRightIcon, accentKind: "switch" },
      { item: { kind: "merge" }, label: "Merge", description: "Join paths back into one", icon: MergeIcon, accentKind: "merge" },
      { item: { kind: "loop" }, label: "Loop", description: "Run steps once per line", icon: RepeatIcon, accentKind: "loop" },
      { item: { kind: "evaluation" }, label: "Evaluation", description: "Log outputs and score quality in a test run", icon: GaugeIcon, accentKind: "evaluation" },
      { item: { kind: "wait" }, label: "Wait", description: "Pause the run for a while", icon: TimerIcon, accentKind: "wait" },
      { item: { kind: "stop" }, label: "Stop and Error", description: "End the run here", icon: OctagonXIcon, accentKind: "stop" },
      { item: { kind: "end" }, label: "End", description: "Finish the run", icon: SquareIcon, accentKind: "end" },
    ],
  },
  {
    title: "Core",
    description: "Basics every workflow needs",
    icon: CodeXmlIcon,
    entries: [
      { item: { kind: "code" }, label: "Code", description: "Run your own JavaScript", icon: CodeXmlIcon, accentKind: "code" },
      { item: { kind: "noop" }, label: "No Operation", description: "Pass through, do nothing", icon: CircleDashedIcon, accentKind: "noop" },
    ],
  },
  {
    title: "Human review",
    description: "Add human approval steps",
    icon: UserCheckIcon,
    entries: [
      { item: { kind: "approval" }, label: "Human Approval", description: "Pause and wait for a yes or no", icon: UserCheckIcon, accentKind: "approval" },
    ],
  },
  {
    title: "Add another trigger",
    description: "Start the workflow another way",
    icon: ZapIcon,
    entries: [
      { item: { kind: "start" }, label: "Start", description: "Where a run begins", icon: PlayIcon, accentKind: "start" },
      {
        item: { kind: "webhook" },
        label: "Webhook",
        description: "Start the workflow when an HTTP call comes in",
        icon: WebhookIcon,
        accentKind: "webhook",
      },
      {
        item: { kind: "form" },
        label: "Form",
        description: "Start the workflow from a public form page",
        icon: ClipboardListIcon,
        accentKind: "form",
      },
      {
        item: { kind: "evaluationtrigger" },
        label: "Evaluation Trigger",
        description: "Start the workflow once per row of a test dataset",
        icon: FlaskConicalIcon,
        accentKind: "evaluationtrigger",
      },
    ],
  },
];

function PaletteEntry({ entry, onAdd }: { entry: PaletteEntryDef; onAdd: (item: PaletteItem) => void }) {
  const Icon = entry.icon;
  return (
    <button
      type="button"
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(DND_MIME, JSON.stringify(entry.item));
        event.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => onAdd(entry.item)}
      className="group flex w-full cursor-grab items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60 active:cursor-grabbing"
      title="Drag onto the canvas, or click to add"
    >
      <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-xl", NODE_ACCENTS[entry.accentKind].tile)}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{entry.label}</span>
        <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{entry.description}</span>
      </span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground/70 group-hover:text-foreground" />
    </button>
  );
}

/**
 * The nodes panel: a right-side overlay like n8n's — "What happens next?",
 * category rows that drill into their nodes, search across everything.
 * Drag an item onto the canvas, or click it to add it.
 */
export function NodePalette({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (item: PaletteItem) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | null>(null);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return CATEGORIES.flatMap((c) => c.entries).filter(
      (e) => e.label.toLowerCase().includes(q) || e.description.toLowerCase().includes(q),
    );
  }, [query]);

  if (!open) return null;

  function close() {
    setQuery("");
    setCategory(null);
    onOpenChange(false);
  }

  function add(item: PaletteItem) {
    onAdd(item);
    close();
  }

  const drilled = !searchResults && category;

  return (
    <div className="absolute inset-y-0 right-0 z-30 flex w-[min(92vw,372px)] flex-col border-l bg-background shadow-xl">
      <div className="flex items-start gap-2 px-4 pt-4 pb-3">
        {drilled ? (
          <>
            <button type="button" onClick={() => setCategory(null)} aria-label="Back to categories" className="mt-0.5 rounded-md p-1 hover:bg-muted">
              <ArrowLeftIcon className="size-4" />
            </button>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold">{category.title}</h2>
              <p className="text-[13px] text-muted-foreground">Select a node to add to your workflow</p>
            </div>
          </>
        ) : (
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">What happens next?</h2>
            <p className="text-[13px] text-muted-foreground">Add a step — or use AI to build something for you</p>
          </div>
        )}
        <button type="button" onClick={close} aria-label="Close panel" className="rounded-md p-1 hover:bg-muted">
          <XIcon className="size-4" />
        </button>
      </div>
      <div className="px-4 pb-2">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search nodes..."
            autoFocus
            className="h-10 w-full rounded-lg border bg-background pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus:border-brand focus:ring-2 focus:ring-brand/30"
          />
        </div>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        {searchResults ? (
          <div className="divide-y">
            {searchResults.map((entry) => (
              <PaletteEntry key={entry.label} entry={entry} onAdd={add} />
            ))}
            {searchResults.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">No node matches “{query}”.</p>
            )}
          </div>
        ) : drilled ? (
          <div className="divide-y">
            {category.entries.map((entry) => (
              <PaletteEntry key={entry.label} entry={entry} onAdd={add} />
            ))}
          </div>
        ) : (
          <div className="divide-y">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              return (
                <button
                  key={c.title}
                  type="button"
                  onClick={() => setCategory(c)}
                  className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60"
                >
                  <Icon className="size-5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{c.title}</span>
                    <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{c.description}</span>
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground/70 group-hover:text-foreground" />
                </button>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

export function PaletteTriggerButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Add a node"
      className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <PlusIcon className="size-5" />
    </button>
  );
}
