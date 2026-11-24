import { BotIcon, FlagIcon, GitBranchIcon, PlayIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ToolIcon } from "@/components/builder/tool-icons";
import { CtaBand, PageIntro } from "@/components/marketing/blocks";
import { FeatureCard } from "@/components/marketing/feature-card";
import { Button } from "@/components/ui/button";
import { TOOL_CATALOG } from "@/lib/tools/catalog";

export const metadata: Metadata = {
  title: "Integrations",
  description: "Built-in BuilderAI tools: calculator, web search, weather, date and time, and an HTTP request tool for any API you define.",
  alternates: { canonical: "/integrations" },
};

const NODES = [
  { icon: PlayIcon, title: "Start", body: "Where a chat message enters the graph." },
  { icon: BotIcon, title: "Agent", body: "A Claude call with a prompt, a model, and a tool budget." },
  { icon: GitBranchIcon, title: "Router", body: "Picks one outgoing branch from the message." },
  { icon: FlagIcon, title: "End", body: "Marks the branch as finished." },
];

export default function IntegrationsPage() {
  return (
    <>
      <PageIntro
        eyebrow="Integrations"
        title="The tools this app can run."
        body="Five tools ship today, plus any REST API you describe on an HTTP node. There is no directory of thousands of apps."
      >
        <Button className="h-11 rounded-full px-5" asChild>
          <Link href="/sign-up">Use them on a canvas</Link>
        </Button>
      </PageIntro>
      <section className="mx-auto max-w-6xl px-4">
        <h2 className="text-sm font-medium text-muted-foreground">Tools</h2>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          {TOOL_CATALOG.map((tool, index) => (
            <FeatureCard
              key={tool.id}
              id={tool.id}
              index={index}
              icon={<ToolIcon toolId={tool.id} />}
              title={tool.label}
              body={tool.summary}
              action={{ href: "/sign-up", label: "Use on a canvas" }}
              more={{ href: "/workflows", label: "Learn more" }}
            />
          ))}
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-sm font-medium text-muted-foreground">Nodes</h2>
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {NODES.map(({ icon: Icon, title, body }, index) => (
            <FeatureCard key={title} index={index} as="h3" icon={<Icon />} title={title} body={body} />
          ))}
        </div>
      </section>
      <CtaBand title="Point the HTTP tool at your API." body="Set the URL, the method, and {{placeholders}}. The model fills the placeholders." />
    </>
  );
}
