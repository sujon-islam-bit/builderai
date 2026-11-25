import { ArrowRightIcon, BotIcon, GitForkIcon } from "lucide-react";
import type { Metadata } from "next";
import { toolIcon } from "@/components/builder/tool-icons";
import { HomeTabs } from "@/components/home/home-tabs";
import { AgentIcon } from "@/components/templates/template-icon";
import { UseTemplateButton } from "@/components/templates/use-template-button";
import { Badge } from "@/components/ui/badge";
import { listPublishedTemplates } from "@/lib/agents/all-templates";

export const metadata: Metadata = { title: "Templates" };

/** Built-in templates are code; the owner's custom templates live in settings. */
export default async function TemplatesPage() {
  const AGENT_TEMPLATES = await listPublishedTemplates();
  return (
    <>
      <HomeTabs />
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Templates</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Ready-made agents you can use in one click. Each one becomes your own copy to customize.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {AGENT_TEMPLATES.map((template) => {
          const graph = template.build();
          const agents = graph.nodes.filter((n) => n.type === "agent");
          const tools = graph.nodes.flatMap((n) => (n.type === "tool" ? [n] : []));
          const hasRouter = graph.nodes.some((n) => n.type === "router");

          return (
            <div key={template.id} className="flex flex-col rounded-xl border bg-card p-5">
              <div className="flex items-start gap-3">
                <AgentIcon templateId={template.id} />
                <div className="min-w-0 flex-1">
                  <h2 className="font-medium">{template.name}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{template.description}</p>
                </div>
              </div>

              {/* A compact, read-only picture of the flow */}
              <div className="mt-4 flex flex-wrap items-center gap-1.5 rounded-lg bg-muted/50 p-3 text-xs">
                <span className="rounded-md border bg-background px-2 py-1 font-medium text-emerald-600 dark:text-emerald-400">Start</span>
                <ArrowRightIcon className="size-3 text-muted-foreground" />
                {hasRouter && (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 font-medium text-sky-600 dark:text-sky-400">
                      <GitForkIcon className="size-3" /> Router
                    </span>
                    <ArrowRightIcon className="size-3 text-muted-foreground" />
                  </>
                )}
                {agents.map((a, i) => (
                  <span key={a.id} className="inline-flex items-center gap-1">
                    {i > 0 && <span className="text-muted-foreground">→</span>}
                    <span className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 font-medium text-brand">
                      <BotIcon className="size-3" /> {a.data.label}
                    </span>
                  </span>
                ))}
                <ArrowRightIcon className="size-3 text-muted-foreground" />
                <span className="rounded-md border bg-background px-2 py-1 font-medium text-rose-600 dark:text-rose-400">End</span>
              </div>

              <div className="mt-4 flex flex-1 flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {tools.map((t) => {
                    const Icon = toolIcon(t.data.toolId);
                    return (
                      <Badge key={t.id} variant="outline" className="gap-1">
                        <Icon className="size-3 text-amber-600 dark:text-amber-400" /> {t.data.label}
                      </Badge>
                    );
                  })}
                </div>
                <UseTemplateButton templateId={template.id} size="sm" />
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </>
  );
}
