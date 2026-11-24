"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Label + control + optional hint, with an auto-generated id for accessibility. */
export function Field({
  label,
  hint,
  action,
  className,
  children,
}: {
  label: string;
  hint?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn("grid gap-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs font-medium">
          {label}
        </Label>
        {action}
      </div>
      {children(id)}
      {hint && <p className="text-[11px] leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4">
      <h3 className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

export interface KeyValuePair {
  key: string;
  value: string;
}

export function KeyValueEditor({
  value,
  onChange,
  keyPlaceholder = "Key",
  valuePlaceholder = "Value",
}: {
  value: KeyValuePair[];
  onChange: (value: KeyValuePair[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
}) {
  const update = (index: number, patch: Partial<KeyValuePair>) =>
    onChange(value.map((pair, i) => (i === index ? { ...pair, ...patch } : pair)));

  return (
    <div className="grid gap-1.5">
      {value.map((pair, index) => (
        <div key={index} className="flex gap-1.5">
          <Input
            value={pair.key}
            onChange={(e) => update(index, { key: e.target.value })}
            placeholder={keyPlaceholder}
            className="h-8 w-2/5 font-mono text-xs"
            aria-label="Header name"
          />
          <Input
            value={pair.value}
            onChange={(e) => update(index, { value: e.target.value })}
            placeholder={valuePlaceholder}
            className="h-8 flex-1 font-mono text-xs"
            aria-label="Header value"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onChange(value.filter((_, i) => i !== index))}
            aria-label="Remove"
          >
            <XIcon />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        onClick={() => onChange([...value, { key: "", value: "" }])}
      >
        <PlusIcon /> Add
      </Button>
    </div>
  );
}
