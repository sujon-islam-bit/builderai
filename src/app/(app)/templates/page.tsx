import type { Metadata } from "next";
import { TemplatesLibrary, type LibraryTemplate } from "@/components/templates/templates-library";
import { listPublishedTemplates } from "@/lib/agents/all-templates";
import { summarizeGraph } from "@/lib/agents/template-summary";

export const metadata: Metadata = { title: "Templates" };

/**
 * The Templates library: ready-made workflows, grouped on shelves like
 * n8n's public library — search, filter by category, open one to see its
 * blocks, and use it to get a copy of your own.
 */
export default async function TemplatesPage() {
  const listed = await listPublishedTemplates();
  const templates: LibraryTemplate[] = listed.map((t) => {
    const summary = summarizeGraph(t.build());
    return {
      id: t.id,
      name: t.name,
      description: t.description,
      category: t.category,
      icon: t.icon,
      tags: t.tags,
      steps: summary.steps,
      blockCount: summary.blockCount,
    };
  });

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Templates</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Ready-made workflows you can start from. Pick one and it becomes your own copy — change anything
          afterwards, the template itself never changes.
        </p>
      </div>
      <TemplatesLibrary templates={templates} />
    </div>
  );
}
