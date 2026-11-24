import { CalculatorIcon, CloudSunIcon, GitPullRequestIcon, MessageCircleIcon, SearchIcon, WebhookIcon, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CtaBand, PageIntro } from "@/components/marketing/blocks";
import { FeatureCard } from "@/components/marketing/feature-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { type AgentTemplate } from "@/lib/agents/templates";
import { listPublishedTemplates } from "@/lib/agents/all-templates";

export const metadata: Metadata = {
  title: "Templates",
  description: "Ready-made BuilderAI agents: research, chat, pull-request review, weather, a router, and a custom HTTP API.",
  alternates: { canonical: "/workflows" },
};

const ICONS: Record<AgentTemplate["icon"], LucideIcon> = {
  search: SearchIcon,
  message: MessageCircleIcon,
  git: GitPullRequestIcon,
  cloud: CloudSunIcon,
  calculator: CalculatorIcon,
  webhook: WebhookIcon,
};

/** The template list merges code templates with the owner's custom ones
 *  (database), so it streams in behind a Suspense boundary. */
async function WorkflowGrid() {
  const AGENT_TEMPLATES = await listPublishedTemplates();
  return (
    <section className="mx-auto grid max-w-6xl gap-6 px-4 pb-8 md:grid-cols-2">
      {AGENT_TEMPLATES.map((template, index) => {
        const Icon = ICONS[template.icon];
        return (
          <FeatureCard
            key={template.id}
            id={template.id}
            index={index}
            icon={<Icon />}
            title={template.name}
            body={template.description}
            chips={template.tags}
            action={{ href: "/templates", label: "Use this template" }}
          />
        );
      })}
    </section>
  );
}

function WorkflowGridFallback() {
  return (
    <section className="mx-auto grid max-w-6xl gap-6 px-4 pb-8 md:grid-cols-2" aria-busy="true">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-44 rounded-[28px]" />
      ))}
    </section>
  );
}

export default function WorkflowsPage() {
  return (
    <>
      <PageIntro
        eyebrow="Templates"
        title="Start from a graph that already runs."
        body="Using a template copies it into your account. Editing your copy does not change the template."
      >
        <Button className="h-11 rounded-full px-5" asChild>
          <Link href="/templates">Use one in the app</Link>
        </Button>
      </PageIntro>
      <Suspense fallback={<WorkflowGridFallback />}>
        <WorkflowGrid />
      </Suspense>
      <CtaBand title="Copy a template, then change the prompt." body="Sign in and the same list is waiting on the templates page." />
    </>
  );
}
