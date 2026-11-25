"use client";

import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AgentIcon } from "@/components/templates/template-icon";
import { UseTemplateButton } from "@/components/templates/use-template-button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface LibraryTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: "search" | "message" | "git" | "cloud" | "calculator" | "webhook";
  tags: string[];
  steps: { kindLabel: string; label: string }[];
  blockCount: number;
}

type SortMode = "featured" | "name" | "steps";

/**
 * The Templates library: search + category shelves + cards, like n8n's
 * public library — but in-app and only with our own templates. Picking a
 * template creates a real workflow the user owns.
 */
export function TemplatesLibrary({ templates }: { templates: LibraryTemplate[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [sort, setSort] = useState<SortMode>("featured");

  const categories = useMemo(() => {
    const seen: string[] = [];
    for (const t of templates) if (!seen.includes(t.category)) seen.push(t.category);
    return seen;
  }, [templates]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = templates.filter((t) => {
      if (category !== "All" && t.category !== category) return false;
      if (!q) return true;
      const hay = [t.name, t.description, t.category, ...t.tags, ...t.steps.map((s) => s.kindLabel)]
        .join(" ")
        .toLowerCase();
      return q.split(/\s+/).every((word) => hay.includes(word));
    });
    if (sort === "name") rows = [...rows].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "steps") rows = [...rows].sort((a, b) => b.blockCount - a.blockCount);
    return rows;
  }, [templates, query, category, sort]);

  const filtering = query.trim() !== "" || category !== "All";

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search templates…"
            className="pl-9"
            aria-label="Search templates"
          />
        </div>
        <Select value={sort} onValueChange={(v) => setSort(v as SortMode)}>
          <SelectTrigger className="w-44" aria-label="Sort templates">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="featured">Featured first</SelectItem>
            <SelectItem value="name">Name A–Z</SelectItem>
            <SelectItem value="steps">Most blocks</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Template categories">
        {["All", ...categories].map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={category === c}
            onClick={() => setCategory(c)}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
              category === c
                ? "border-foreground bg-foreground font-medium text-background"
                : "bg-background hover:bg-muted",
            )}
          >
            {c}
            <span className="ml-1.5 text-xs opacity-60">
              {c === "All" ? templates.length : templates.filter((t) => t.category === c).length}
            </span>
          </button>
        ))}
      </div>

      {filtering && (
        <p className="text-sm text-muted-foreground" role="status">
          {visible.length} template{visible.length === 1 ? "" : "s"} found
          {query.trim() && (
            <>
              {" "}
              for “{query.trim()}”
            </>
          )}
          {category !== "All" && <> in {category}</>}.
        </p>
      )}

      {visible.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-xl border border-dashed px-6 py-16 text-center">
          <p className="font-medium">No templates found</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Nothing matches that search. Try a different word, or clear the search to see every template.
          </p>
          <button
            onClick={() => {
              setQuery("");
              setCategory("All");
            }}
            className="mt-2 rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((t) => (
            <div key={t.id} className="group relative flex flex-col rounded-xl border bg-card p-5 transition-shadow hover:shadow-md">
              <Link href={`/templates/${t.id}`} className="absolute inset-0 rounded-xl" aria-label={t.name} />
              <div className="flex items-start gap-3">
                <AgentIcon templateId={t.id} />
                <div className="min-w-0 flex-1">
                  <h2 className="font-medium">{t.name}</h2>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{t.description}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                {t.steps.slice(0, 3).map((s, i) => (
                  <span key={i} className="rounded-md border bg-background px-2 py-1 text-xs font-medium">
                    {s.kindLabel}
                  </span>
                ))}
                {t.steps.length > 3 && (
                  <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                    +{t.steps.length - 3} more
                  </span>
                )}
              </div>
              <div className="relative z-10 mt-5 flex items-center justify-between gap-3">
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                  {t.category}
                </span>
                <UseTemplateButton templateId={t.id} size="sm" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
