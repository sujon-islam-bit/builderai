import { BanIcon, GaugeIcon, HistoryIcon, PlayIcon, ScrollTextIcon, MessagesSquareIcon, WrenchIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CtaBand, PageIntro } from "@/components/marketing/blocks";
import { FeatureCard } from "@/components/marketing/feature-card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "AI agents",
  description: "Agent nodes run Claude with a system prompt, an effort level, attached tools, and a limit on how many tools they may call.",
  alternates: { canonical: "/ai-agents" },
};

const PARTS = [
  {
    icon: ScrollTextIcon,
    title: "System prompt",
    body: "The instructions live on the node. Change them, save, and the next chat uses the new prompt.",
    chips: ["Instructions live on the node", "Save, then the next chat uses them"],
  },
  {
    icon: GaugeIcon,
    title: "Model and effort",
    body: "Pick a Claude model and how hard it should think. The default is the model configured for this app.",
    chips: ["Pick a Claude model", "Set how hard it thinks", "Default is the app model"],
  },
  {
    icon: WrenchIcon,
    title: "Tools on the canvas",
    body: "Draw an edge from the agent to a tool node. The model only sees the tools you connected.",
    chips: ["Edge from the agent to a tool", "Only connected tools are visible"],
  },
  {
    icon: BanIcon,
    title: "A cap on tool calls",
    body: "Each agent has a maximum number of tool calls so a loop cannot run away inside one turn.",
    chips: ["A maximum on each agent", "A loop stops inside one turn"],
  },
  {
    icon: MessagesSquareIcon,
    title: "Streaming reply",
    body: "The test chat shows tokens as they arrive, then the tool cards once a call finishes.",
    chips: ["Tokens as they arrive", "Tool cards when a call finishes"],
  },
  {
    icon: HistoryIcon,
    title: "Memory in the chat template",
    body: "The general chat template keeps the conversation. Other templates start from the prompt you wrote.",
    chips: ["General chat keeps the thread", "Other templates start from your prompt"],
  },
];

const RUN = ["The chat message enters at Start.", "A router can pick a branch before any model call.", "The agent calls Claude. A tool runs on the server and the result goes back to the model.", "The reply ends at End, and the chat keeps the tool trace."];

export default function AiAgentsPage() {
  return (
    <>
      <PageIntro
        eyebrow="AI agents"
        title="An agent is a node with a prompt, a model, and tools."
        body="You are not wiring a hidden chain. The agent node is the model call. The edges are the tools and the next step."
      >
        <Button className="h-11 rounded-full px-5" asChild>
          <Link href="/sign-up">Build an agent</Link>
        </Button>
      </PageIntro>
      <section className="mx-auto grid max-w-6xl gap-6 px-4 pb-8 sm:grid-cols-2 lg:grid-cols-3">
        {PARTS.map(({ icon: Icon, title, body, chips }, index) => (
          <FeatureCard
            key={title}
            index={index}
            icon={<Icon />}
            title={title}
            body={body}
            chips={chips}
            action={{ href: "/sign-up", label: "Build an agent" }}
            more={{ href: "/workflows", label: "Learn more" }}
          />
        ))}
      </section>
      <section className="mx-auto max-w-3xl px-4 py-12">
        <FeatureCard
          index={6}
          icon={<PlayIcon />}
          title="What a run does"
          body="The message walks the graph you saved. Nothing runs that is not on the canvas."
          chips={RUN}
          action={{ href: "/sign-up", label: "Build an agent" }}
          more={{ href: "/workflows", label: "Learn more" }}
        />
      </section>
      <CtaBand title="Give an agent one job and the tools for it." body="Start from the research assistant or a blank agent node." />
    </>
  );
}
