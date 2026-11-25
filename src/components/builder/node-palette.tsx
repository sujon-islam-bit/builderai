"use client";

import {
  ArrowLeftRightIcon,
  BotIcon,
  CalendarClockIcon,
  ChevronRightIcon,
  CircleDashedIcon,
  CodeXmlIcon,
  GitForkIcon,
  MergeIcon,
  OctagonXIcon,
  PlayIcon,
  PlusIcon,
  RepeatIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  SplitIcon,
  SquareIcon,
  TimerIcon,
  UserCheckIcon,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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

const SECTIONS: { title: string; entries: PaletteEntryDef[] }[] = [
  {
    title: "Flow",
    entries: [
      { item: { kind: "start" }, label: "Start", description: "Where a run begins", icon: PlayIcon, accentKind: "start" },
      { item: { kind: "end" }, label: "End", description: "Finish the run", icon: SquareIcon, accentKind: "end" },
    ],
  },
  {
    title: "AI",
    entries: [
      { item: { kind: "agent" }, label: "Agent", description: "An AI step that thinks and replies", icon: BotIcon, accentKind: "agent" },
      { item: { kind: "router" }, label: "Router", description: "AI picks the path", icon: GitForkIcon, accentKind: "router" },
    ],
  },
  {
    title: "Logic",
    entries: [
      { item: { kind: "if" }, label: "If", description: "Two paths: true or false", icon: SplitIcon, accentKind: "if" },
      { item: { kind: "switch" }, label: "Switch", description: "Many paths, picked by rules", icon: ArrowLeftRightIcon, accentKind: "switch" },
      { item: { kind: "set" }, label: "Set", description: "Save values, rewrite the text", icon: SlidersHorizontalIcon, accentKind: "set" },
      { item: { kind: "code" }, label: "Code", description: "Run your own JavaScript", icon: CodeXmlIcon, accentKind: "code" },
      { item: { kind: "wait" }, label: "Wait", description: "Pause the run for a while", icon: TimerIcon, accentKind: "wait" },
      { item: { kind: "loop" }, label: "Loop", description: "Run steps once per line", icon: RepeatIcon, accentKind: "loop" },
      { item: { kind: "datetime" }, label: "Date & Time", description: "Now, reformat, add or subtract", icon: CalendarClockIcon, accentKind: "datetime" },
      { item: { kind: "merge" }, label: "Merge", description: "Join paths back into one", icon: MergeIcon, accentKind: "merge" },
      { item: { kind: "noop" }, label: "No Operation", description: "Pass through, do nothing", icon: CircleDashedIcon, accentKind: "noop" },
      { item: { kind: "stop" }, label: "Stop and Error", description: "End the run here", icon: OctagonXIcon, accentKind: "stop" },
      { item: { kind: "approval" }, label: "Human Approval", description: "Pause and wait for a yes or no", icon: UserCheckIcon, accentKind: "approval" },
    ],
  },
  {
    title: "Tools",
    entries: TOOL_CATALOG.map((tool) => ({
      item: { kind: "tool" as NodeKind, toolId: tool.id },
      label: tool.label,
      description: tool.summary,
      icon: toolIcon(tool.id),
      accentKind: "tool" as NodeKind,
    })),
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
      className="group flex w-full cursor-grab items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left transition-colors hover:border-brand/40 hover:bg-muted/40 active:cursor-grabbing"
      title="Drag onto the canvas, or click to add"
    >
      <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-xl", NODE_ACCENTS[entry.accentKind].tile)}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{entry.label}</span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{entry.description}</span>
      </span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground/70 group-hover:text-foreground" />
    </button>
  );
}

/**
 * The "+" panel: search + categories, like n8n's node panel.
 * Drag an item onto the canvas, or click it to add it.
 * The builder owns `open` so it can also close the dialog after a drop.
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

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SECTIONS;
    return SECTIONS.map((section) => ({
      ...section,
      entries: section.entries.filter(
        (e) => e.label.toLowerCase().includes(q) || e.description.toLowerCase().includes(q),
      ),
    })).filter((section) => section.entries.length > 0);
  }, [query]);

  function add(item: PaletteItem) {
    onAdd(item);
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setQuery("");
        onOpenChange(next);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="absolute top-3 left-3 z-10 size-9 rounded-lg bg-background shadow-sm"
          aria-label="Add a node"
        >
          <PlusIcon />
        </Button>
      </DialogTrigger>
      <DialogContent className="gap-4 p-5 sm:max-w-[28rem]">
        <DialogHeader className="pr-8">
          <DialogTitle>Add a step</DialogTitle>
          <DialogDescription>Search, then click a step — or drag it onto the canvas.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search steps… (try “loop” or “if”)"
            className="pl-9"
            autoFocus
          />
        </div>
        <ScrollArea className="max-h-[55vh] pr-1">
          <div className="grid gap-5">
            {sections.map((section) => (
              <section key={section.title} className="grid gap-2">
                <h2 className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{section.title}</h2>
                {section.entries.map((entry) => (
                  <PaletteEntry key={entry.label} entry={entry} onAdd={add} />
                ))}
              </section>
            ))}
            {sections.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">No step matches “{query}”.</p>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
