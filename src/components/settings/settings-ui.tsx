"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** Every settings page opens with a title + one plain line (shohoj design). */
export function SettingsHeader({ title, plain, children }: { title: string; plain: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{plain}</p>
      </div>
      {children}
    </div>
  );
}

export function SoonPill() {
  return (
    <Badge variant="secondary" className="shrink-0 text-[10px] font-medium">
      Soon
    </Badge>
  );
}

/**
 * The honest gated state, mirroring how n8n itself shows plan-gated pages:
 * a plain explanation and no working controls.
 */
export function GatedState({ title, plain }: { title: string; plain: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
        <p className="text-base font-medium">{title}</p>
        <p className="max-w-md text-sm text-muted-foreground">{plain}</p>
        <Badge variant="outline" className="mt-2">
          Higher plan
        </Badge>
      </CardContent>
    </Card>
  );
}

/** A switch row wired to a real server action; rolls back if the write fails. */
export function ToggleRow({
  label,
  plain,
  initial,
  onToggle,
}: {
  label: string;
  plain: string;
  initial: boolean;
  onToggle: (enabled: boolean) => Promise<{ ok: boolean }>;
}) {
  const [on, setOn] = useState(initial);
  const [, startTransition] = useTransition();
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-sm text-muted-foreground">{plain}</p>
      </div>
      <Switch
        checked={on}
        onCheckedChange={(next) => {
          setOn(next);
          startTransition(async () => {
            const res = await onToggle(next);
            if (!res.ok) setOn(!next);
          });
        }}
        aria-label={label}
      />
    </div>
  );
}

/** A disabled switch row with a plan tag — the shape n8n shows for gated policies. */
export function GatedToggleRow({ label, plain, tag = "Higher plan" }: { label: string; plain: string; tag?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm font-medium">
          {label}
          <Badge variant="outline" className={cn("text-[10px]")}>
            {tag}
          </Badge>
        </p>
        <p className="text-sm text-muted-foreground">{plain}</p>
      </div>
      <Switch checked={false} disabled aria-label={label} />
    </div>
  );
}
