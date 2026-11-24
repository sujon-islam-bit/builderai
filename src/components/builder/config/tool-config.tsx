"use client";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { ToolNodeData } from "@/lib/agents/schema";
import { getToolCatalogEntry, type ToolConfigField } from "@/lib/tools/catalog";
import { cn } from "@/lib/utils";
import { Field, KeyValueEditor, type KeyValuePair, Section } from "./fields";
import { clampNumberSetting } from "./tool-settings";

const PLACEHOLDER = /\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}/g;

function placeholdersIn(config: Record<string, unknown>) {
  const sources = [String(config.url ?? ""), String(config.body ?? "")];
  if (Array.isArray(config.headers)) sources.push(...(config.headers as KeyValuePair[]).map((h) => h.value ?? ""));
  return [...new Set(sources.flatMap((s) => [...s.matchAll(PLACEHOLDER)].map((m) => m[1])))];
}

/** Renders one catalog-described setting. New tools get a settings form for free. */
function ConfigFieldInput({
  field,
  value,
  onChange,
}: {
  field: ToolConfigField;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  return (
    <Field label={field.label} hint={field.help}>
      {(id) => {
        switch (field.type) {
          case "text":
            return (
              <Input
                id={id}
                value={String(value ?? "")}
                placeholder={field.placeholder}
                onChange={(e) => onChange(e.target.value)}
                className={cn(field.monospace && "font-mono text-xs")}
              />
            );
          case "textarea":
            return (
              <Textarea
                id={id}
                value={String(value ?? "")}
                placeholder={field.placeholder}
                rows={field.rows ?? 4}
                onChange={(e) => onChange(e.target.value)}
                className={cn(field.monospace && "font-mono text-xs")}
              />
            );
          case "number":
            return (
              <Input
                id={id}
                type="number"
                value={value === undefined || value === null ? "" : String(value)}
                min={field.min}
                max={field.max}
                step={field.step}
                onChange={(e) => {
                  const typed = e.target.value === "" ? undefined : Number(e.target.value);
                  // Above the max can be fixed right away; below the min may just be
                  // a number still being typed (e.g. "5" on the way to "5000").
                  onChange(typed !== undefined && field.max !== undefined && typed > field.max ? field.max : typed);
                }}
                onBlur={() => {
                  const clamped = clampNumberSetting(field, value);
                  if (clamped !== value) onChange(clamped);
                }}
              />
            );
          case "select":
            return (
              <Select value={String(value ?? field.options[0]?.value)} onValueChange={(onChange)}>
                <SelectTrigger id={id} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {field.options.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            );
          case "switch":
            return <Switch id={id} checked={Boolean(value)} onCheckedChange={onChange} />;
          case "keyvalue":
            return (
              <KeyValueEditor
                value={Array.isArray(value) ? (value as KeyValuePair[]) : []}
                onChange={onChange}
                keyPlaceholder={field.keyPlaceholder}
                valuePlaceholder={field.valuePlaceholder}
              />
            );
        }
      }}
    </Field>
  );
}

export function ToolConfig({ data, onChange }: { data: ToolNodeData; onChange: (patch: Partial<ToolNodeData>) => void }) {
  const entry = getToolCatalogEntry(data.toolId);
  const fixedName = data.toolId === "web_search" && data.config.provider !== "tavily";
  const params = data.toolId === "http_request" ? placeholdersIn(data.config) : [];
  const setConfig = (key: string, value: unknown) => onChange({ config: { ...data.config, [key]: value } });

  return (
    <div className="grid gap-7">
      <Section title="Basics">
        <Field label="Name">
          {(id) => <Input id={id} value={data.label} maxLength={80} onChange={(e) => onChange({ label: e.target.value })} />}
        </Field>
        <Field
          label="Function name"
          hint={
            fixedName
              ? "Claude's built-in web search is always called web_search."
              : "The name Claude calls. Letters, numbers, _ and -. Must be unique per agent."
          }
        >
          {(id) => (
            <Input
              id={id}
              value={fixedName ? "web_search" : data.name}
              disabled={fixedName}
              maxLength={64}
              onChange={(e) => onChange({ name: e.target.value.replace(/[^a-zA-Z0-9_-]/g, "_") })}
              className="font-mono text-xs"
            />
          )}
        </Field>
        <Field label="Description for Claude" hint="Explain what the tool does and when to use it. Clear descriptions help Claude pick the right tool.">
          {(id) => (
            <Textarea
              id={id}
              value={data.description}
              rows={4}
              maxLength={4000}
              onChange={(e) => onChange({ description: e.target.value })}
              className="text-xs leading-relaxed"
            />
          )}
        </Field>
      </Section>
      {entry && entry.fields.length > 0 && (
        <Section title={`${entry.label} settings`}>
          {entry.fields.map((field) => (
            <ConfigFieldInput
              key={field.key}
              field={field}
              value={data.config[field.key]}
              onChange={(value) => setConfig(field.key, value)}
            />
          ))}
          {data.toolId === "http_request" && (
            <div className="grid gap-1.5">
              <span className="text-xs font-medium">Parameters Claude will fill in</span>
              {params.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  None. Add placeholders like <code className="font-mono">{`{{city}}`}</code> to the URL, headers or body.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {params.map((p) => (
                    <Badge key={p} variant="secondary" className="font-mono">
                      {p}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          )}
        </Section>
      )}
    </div>
  );
}
