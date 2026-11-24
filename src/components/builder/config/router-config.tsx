"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CLAUDE_MODELS } from "@/lib/agents/models";
import type { RouterNodeData, RouterRoute } from "@/lib/agents/schema";
import { Field, Section } from "./fields";

function newRouteId() {
  return `route_${Math.random().toString(36).slice(2, 7)}`;
}

/** "refund, invoice," → ["refund", "invoice"] */
function parseKeywords(text: string) {
  return text
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 50);
}

/**
 * Comma-separated keywords. While the field has focus it shows exactly what
 * was typed (so a trailing "," can be deleted again); the parsed list goes to
 * the graph on every keystroke, and the text is tidied up on blur.
 */
function KeywordsInput({ keywords, onChange }: { keywords: string[]; onChange: (keywords: string[]) => void }) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <Input
      value={draft ?? keywords.join(", ")}
      onFocus={() => setDraft(keywords.join(", "))}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(parseKeywords(e.target.value));
      }}
      onBlur={() => setDraft(null)}
      placeholder="refund, invoice, billing"
      className="h-8 text-xs"
      aria-label="Route keywords"
    />
  );
}

interface RouterConfigProps {
  data: RouterNodeData;
  onChange: (patch: Partial<RouterNodeData>) => void;
  /** Called when a route is deleted so its edge can be removed too */
  onRouteRemoved: (routeId: string) => void;
}

export function RouterConfig({ data, onChange, onRouteRemoved }: RouterConfigProps) {
  const updateRoute = (id: string, patch: Partial<RouterRoute>) =>
    onChange({ routes: data.routes.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  return (
    <div className="grid gap-7">
      <Section title="Basics">
        <Field label="Name">
          {(id) => <Input id={id} value={data.label} maxLength={80} onChange={(e) => onChange({ label: e.target.value })} />}
        </Field>
        <Field
          label="Routing mode"
          hint={
            data.mode === "llm"
              ? "Claude reads the input and picks the best route from your descriptions."
              : "The first route whose keyword appears in the input wins (case-insensitive)."
          }
        >
          {(id) => (
            <Select value={data.mode} onValueChange={(mode) => onChange({ mode: mode as RouterNodeData["mode"] })}>
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="llm">LLM classification</SelectItem>
                <SelectItem value="keyword">Keyword match</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field label="Route based on">
          {(id) => (
            <Select value={data.input} onValueChange={(input) => onChange({ input: input as RouterNodeData["input"] })}>
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="user_message">The user&apos;s message</SelectItem>
                <SelectItem value="last_output">The previous agent&apos;s output</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
        {data.mode === "llm" && (
          <>
            <Field label="Classifier model">
              {(id) => (
                <Select value={data.model} onValueChange={(model) => onChange({ model })}>
                  <SelectTrigger id={id} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CLAUDE_MODELS.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            <Field label="Extra instructions (optional)">
              {(id) => (
                <Textarea
                  id={id}
                  rows={3}
                  value={data.instructions}
                  maxLength={4000}
                  onChange={(e) => onChange({ instructions: e.target.value })}
                  placeholder="e.g. Prefer the billing route for anything about invoices."
                  className="text-xs"
                />
              )}
            </Field>
          </>
        )}
      </Section>
      <Section title={`Routes (${data.routes.length})`}>
        <div className="grid gap-3">
          {data.routes.map((route, index) => (
            <div key={route.id} className="grid gap-2.5 rounded-lg border p-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-5 shrink-0 items-center justify-center rounded bg-sky-500/15 text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                  {index + 1}
                </span>
                <Input
                  value={route.label}
                  maxLength={60}
                  onChange={(e) => updateRoute(route.id, { label: e.target.value })}
                  className="h-8"
                  aria-label="Route name"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={data.routes.length <= 1}
                  onClick={() => {
                    onChange({ routes: data.routes.filter((r) => r.id !== route.id) });
                    onRouteRemoved(route.id);
                  }}
                  aria-label={`Delete route ${route.label}`}
                >
                  <Trash2Icon />
                </Button>
              </div>
              {data.mode === "llm" ? (
                <Textarea
                  rows={2}
                  value={route.description}
                  maxLength={1000}
                  onChange={(e) => updateRoute(route.id, { description: e.target.value })}
                  placeholder="When should Claude pick this route?"
                  className="text-xs"
                  aria-label="Route description"
                />
              ) : (
                <KeywordsInput keywords={route.keywords} onChange={(keywords) => updateRoute(route.id, { keywords })} />
              )}
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          disabled={data.routes.length >= 8}
          onClick={() =>
            onChange({
              routes: [...data.routes, { id: newRouteId(), label: `Route ${data.routes.length + 1}`, description: "", keywords: [] }],
            })
          }
        >
          <PlusIcon /> Add route
        </Button>
        <p className="text-[11px] text-muted-foreground">
          Connect each route&apos;s handle on the canvas to the next step. Anything that matches no route takes{" "}
          <em>Default</em>.
        </p>
      </Section>
    </div>
  );
}
