import { EyeIcon, GitBranchIcon, LayoutTemplateIcon, MessagesSquareIcon, ShieldCheckIcon, WorkflowIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CtaBand, PageIntro } from "@/components/marketing/blocks";
import { FeatureCard } from "@/components/marketing/feature-card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Features",
  description: "The BuilderAI canvas: agent, tool, and router nodes, a live test chat, templates, and server-side tool calls.",
  alternates: { canonical: "/features" },
};

const FEATURES = [
  {
    icon: WorkflowIcon,
    title: "Visual canvas",
    body: "Drag Start, Agent, Tool, Router, and End onto the board and wire them. The saved graph is the thing that runs.",
    chips: ["Drag nodes onto the board", "Wire the graph", "Run the saved flow"],
  },
  {
    icon: MessagesSquareIcon,
    title: "Live test chat",
    body: "Ask the agent you are editing. The reply streams. Each tool call stays attached to the message that triggered it.",
    chips: ["Streaming replies", "Tool calls on the message", "Talk while you edit"],
  },
  {
    icon: GitBranchIcon,
    title: "Routers",
    body: "Send a message down one branch. A math question can hit a calculator agent while a factual question hits search.",
    chips: ["One message, one branch", "Math to the calculator", "Facts to search"],
  },
  {
    icon: LayoutTemplateIcon,
    title: "Templates",
    body: "Research, pull-request review, weather, a custom HTTP API, and a plain chat. Using one copies it into your account.",
    chips: ["Research and review", "Weather and HTTP", "Copied into your account"],
  },
  {
    icon: EyeIcon,
    title: "Validation before you trust a run",
    body: "The graph is checked for missing links and bad tool setup. You see the issue on the canvas, not only as a failed chat.",
    chips: ["Missing links flagged", "Tool setup checked", "Issues on the canvas"],
  },
  {
    icon: ShieldCheckIcon,
    title: "Server-side calls",
    body: "Claude and HTTP tools run on the server. The API key stays there. HTTP targets on private networks are refused.",
    chips: ["Claude stays on the server", "API key never leaves", "Private networks refused"],
  },
];

export default function FeaturesPage() {
  return (
    <>
      <PageIntro
        eyebrow="Product"
        title="The editor, the tools, and the run."
        body="BuilderAI is a canvas for agents. You design the graph, then talk to it. There is no separate automation product hiding behind the page."
      >
        <Button className="h-11 rounded-full px-5" asChild>
          <Link href="/sign-up">Get started</Link>
        </Button>
        <Button variant="outline" className="h-11 rounded-full px-5" asChild>
          <Link href="/workflows">Browse templates</Link>
        </Button>
      </PageIntro>
      <section className="mx-auto grid max-w-6xl gap-6 px-4 pb-16 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, body, chips }, index) => (
          <FeatureCard
            key={title}
            index={index}
            icon={<Icon />}
            title={title}
            body={body}
            chips={chips}
            action={{ href: "/sign-up", label: "Get started" }}
            more={{ href: "/workflows", label: "Learn more" }}
          />
        ))}
      </section>
      <CtaBand title="Open the canvas." body="A blank agent or a template. Both land in the same editor." />
    </>
  );
}
