import { ArrowLeftIcon, SparklesIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReadOnlyCanvas } from "@/components/builder/readonly-canvas";
import { AgentIcon } from "@/components/templates/template-icon";
import { UseTemplateButton } from "@/components/templates/use-template-button";
import { Button } from "@/components/ui/button";
import { findTemplate } from "@/lib/agents/all-templates";
import { summarizeGraph } from "@/lib/agents/template-summary";

export const metadata: Metadata = { title: "Template" };

/**
 * One template, up close: what it does, a picture of its workflow, and the
 * blocks inside it. "Use this template" creates the user's own copy and
 * opens it in the builder.
 */
export default async function TemplateDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={null}>
      <TemplateDetail id={id} />
    </Suspense>
  );
}

async function TemplateDetail({ id }: { id: string }) {
  const found = await findTemplate(id);
  if (!found || !found.published) notFound();
  const template = found.template;
  const graph = template.build();
  const summary = summarizeGraph(graph);

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8">
      <div>
        <Link
          href="/templates"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" /> Back to Templates
        </Link>
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <AgentIcon templateId={template.id} className="size-12" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">{template.name}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{template.description}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <span className="rounded-full bg-foreground px-2.5 py-1 text-xs font-medium text-background">
              {template.category}
            </span>
            {template.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                {tag}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/build">
              <SparklesIcon /> Customize with AI
            </Link>
          </Button>
          <UseTemplateButton templateId={template.id} label="Use this template" />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-[#f5f5f5] dark:bg-neutral-900">
        <div className="h-[380px]">
          <ReadOnlyCanvas graph={graph} />
        </div>
      </div>

      <div className="grid gap-3">
        <h2 className="font-medium">What&apos;s inside</h2>
        <p className="-mt-1 text-sm text-muted-foreground">
          This workflow has {summary.blockCount} blocks. Using it creates your own copy — you can rename,
          rewire or delete any of them afterwards.
        </p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {summary.steps.map((step, i) => (
            <li key={i} className="flex items-center gap-3 rounded-lg border bg-card px-3.5 py-2.5">
              <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium">{step.kindLabel}</span>
              <span className="min-w-0 truncate text-sm">{step.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
