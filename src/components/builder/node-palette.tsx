"use client";

import { BotIcon, ChevronRightIcon, GitForkIcon, type LucideIcon, PlayIcon, PlusIcon, SquareIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { NodeKind } from "@/lib/agents/schema";
import { TOOL_CATALOG } from "@/lib/tools/catalog";
import { cn } from "@/lib/utils";
import { DND_MIME, type PaletteItem } from "./flow-types";
import { NODE_ACCENTS } from "./nodes/base-node";
import { toolIcon } from "./tool-icons";

const FLOW_ITEMS: { kind: NodeKind; label: string; description: string; icon: LucideIcon }[] = [
  { kind: "agent", label: "Agent", description: "A Claude LLM step", icon: BotIcon },
  { kind: "router", label: "Router", description: "Branch on a condition", icon: GitForkIcon },
  { kind: "start", label: "Start", description: "Where a run begins", icon: PlayIcon },
  { kind: "end", label: "End", description: "Finish the run", icon: SquareIcon },
];

function PaletteEntry({
  item,
  label,
  description,
  icon: Icon,
  onAdd,
}: {
  item: PaletteItem;
  label: string;
  description: string;
  icon: LucideIcon;
  onAdd: (item: PaletteItem) => void;
}) {
  return (
    <button
      type="button"
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(DND_MIME, JSON.stringify(item));
        event.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => onAdd(item)}
      className="group flex w-full cursor-grab items-center gap-3 rounded-xl border bg-card px-3 py-3 text-left transition-colors hover:border-brand/40 hover:bg-muted/40 active:cursor-grabbing"
      title="Drag onto the canvas, or click to add"
    >
      <span className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-xl", NODE_ACCENTS[item.kind].tile)}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{label}</span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{description}</span>
      </span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground/70 group-hover:text-foreground" />
    </button>
  );
}

/**
 * Opens from the canvas. Drag an item onto the canvas, or click it to add it.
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
  function add(item: PaletteItem) {
    onAdd(item);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
      <DialogContent className="gap-5 p-5 sm:max-w-[26rem]">
        <DialogHeader className="pr-8">
          <DialogTitle>Add to the flow</DialogTitle>
          <DialogDescription>Pick one step. Click it, or drag it onto the canvas.</DialogDescription>
        </DialogHeader>
        <section className="grid gap-2">
          <h2 className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Flow</h2>
          {FLOW_ITEMS.map((item) => (
            <PaletteEntry key={item.kind} item={{ kind: item.kind }} label={item.label} description={item.description} icon={item.icon} onAdd={add} />
          ))}
        </section>
        <section className="grid gap-2">
          <h2 className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Tools</h2>
          {TOOL_CATALOG.map((tool) => (
            <PaletteEntry
              key={tool.id}
              item={{ kind: "tool", toolId: tool.id }}
              label={tool.label}
              description={tool.summary}
              icon={toolIcon(tool.id)}
              onAdd={add}
            />
          ))}
        </section>
      </DialogContent>
    </Dialog>
  );
}
