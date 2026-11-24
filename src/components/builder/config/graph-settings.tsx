"use client";

import { AlertTriangleIcon, CheckCircle2Icon, OctagonXIcon, PencilIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import type { GraphSettings } from "@/lib/agents/schema";
import type { GraphIssue } from "@/lib/agents/validate";
import { Field, Section } from "./fields";

interface GraphSettingsPanelProps {
  name: string;
  description: string;
  settings: GraphSettings;
  issues: GraphIssue[];
  onSettingsChange: (settings: GraphSettings) => void;
  onRename: () => void;
  onSelectNode: (id: string) => void;
}

const SHORTCUTS: [string, string][] = [
  ["Save", "⌘/Ctrl + S"],
  ["Delete selection", "⌫ / Delete"],
  ["Multi-select", "Shift + drag"],
  ["Send chat message", "Enter"],
];

export function GraphSettingsPanel({ name, description, settings, issues, onSettingsChange, onRename, onSelectNode }: GraphSettingsPanelProps) {
  return (
    <div className="grid gap-7">
      <Section title="Agent">
        <div className="flex items-start gap-2 rounded-lg border p-3">
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{name}</div>
            <p className="mt-0.5 line-clamp-3 text-xs text-muted-foreground">{description || "No description"}</p>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onRename} aria-label="Rename agent">
            <PencilIcon />
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">Select a node on the canvas to configure it.</p>
      </Section>
      <Section title="Run safety">
        <Field
          label={`Recursion limit: ${settings.recursionLimit} steps`}
          hint="Maximum LangGraph steps per run. Each agent turn, tool round or routing decision is one step. Stops runaway loops."
        >
          {(id) => (
            <Slider
              id={id}
              min={5}
              max={150}
              step={1}
              value={[settings.recursionLimit]}
              onValueChange={([recursionLimit]) => onSettingsChange({ ...settings, recursionLimit })}
            />
          )}
        </Field>
      </Section>
      <Section title="Checks">
        {issues.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
            <CheckCircle2Icon className="size-4" /> Graph looks good
          </p>
        ) : (
          <ul className="grid gap-1.5">
            {issues.map((issue, i) => (
              <li key={i}>
                <button
                  type="button"
                  disabled={!issue.nodeId}
                  onClick={() => issue.nodeId && onSelectNode(issue.nodeId)}
                  className="flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left text-xs enabled:hover:bg-muted/60"
                >
                  {issue.level === "error" ? (
                    <OctagonXIcon className="mt-0.5 size-3.5 shrink-0 text-destructive" />
                  ) : (
                    <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
                  )}
                  <span>{issue.message}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Shortcuts">
        <dl className="grid gap-1.5 text-xs">
          {SHORTCUTS.map(([label, keys]) => (
            <div key={label} className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{label}</dt>
              <dd>
                <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px]">{keys}</kbd>
              </dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
}
