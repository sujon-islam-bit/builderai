import {
  BracesIcon,
  EyeIcon,
  GitBranchIcon,
  LayoutTemplateIcon,
  MessageSquareIcon,
  ShieldCheckIcon,
  TagIcon,
  TriangleAlertIcon,
  WorkflowIcon,
  WrenchIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CtaBand } from "@/components/marketing/blocks";
import { FeatureCard } from "@/components/marketing/feature-card";
import { UseCaseSwitcher } from "@/components/marketing/use-case-switcher";
import { WorkflowStage } from "@/components/marketing/workflow-stage";
import { Button } from "@/components/ui/button";
import { PILLARS } from "@/lib/marketing";

export const metadata: Metadata = {
  title: "Visual AI agent builder",
  description:
    "Design agents on a canvas, attach tools, and watch each step while the answer streams back. Powered by Claude and LangGraph.",
  alternates: { canonical: "/" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "BuilderAI",
  applicationCategory: "DeveloperApplication",
  description: "Visual canvas for AI agents with tools, routing, and a live chat.",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

const FACTS = [
  { icon: WrenchIcon, value: "5", label: "Built-in tools, plus a custom HTTP tool" },
  { icon: LayoutTemplateIcon, value: "6", label: "Templates you can copy and change" },
  { icon: WorkflowIcon, value: "7", label: "Canvas that is also the run log" },
];

const PILLAR_ICONS = [WorkflowIcon, WrenchIcon, MessageSquareIcon, ShieldCheckIcon];

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="bg-[radial-gradient(circle,#d9d9d9_1px,transparent_1px)] [background-size:18px_18px] pt-16 pb-8 text-center sm:pt-24 dark:bg-[radial-gradient(circle,#2a2a2a_1px,transparent_1px)]">
        <div className="px-4">
          <h1 className="mx-auto max-w-4xl text-5xl font-medium tracking-tight text-balance sm:text-6xl">
            Design the agent.
            <span className="block">Point at the step.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base text-pretty text-muted-foreground sm:text-lg">
            BuilderAI is the canvas for agents you can follow. Open any step, see what it does, and explain it to anyone who runs it.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button className="h-11 rounded-full bg-[#ffbcca] px-5 text-[13px] tracking-[0.12em] text-[#212121] uppercase hover:bg-[#ffadc4]" asChild>
              <Link href="/sign-up">Get started</Link>
            </Button>
            <Button variant="secondary" className="h-11 rounded-full px-5 text-[13px] tracking-[0.12em] uppercase" asChild>
              <Link href="/contact">Talk to us</Link>
            </Button>
          </div>
        </div>
        <WorkflowStage />
      </section>
      <section className="mx-auto grid max-w-6xl gap-3 px-4 py-10 sm:grid-cols-3">
        {FACTS.map(({ icon: Icon, value, label }) => (
          <div key={label} className="flex items-center gap-4 rounded-2xl bg-muted px-5 py-4">
            <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-foreground shadow-sm dark:bg-[#2a2a2a]">
              <Icon className="size-5" />
            </span>
            <div>
              <div className="text-2xl font-medium">{value}</div>
              <p className="text-sm text-muted-foreground">{label}</p>
            </div>
          </div>
        ))}
      </section>
      <UseCaseSwitcher />
      <section className="mx-auto max-w-6xl px-4 py-20">
        <h2 className="max-w-3xl text-4xl font-medium tracking-tight text-balance sm:text-6xl">Watch the run. Read every step.</h2>
        <p className="mt-5 max-w-xl text-muted-foreground">Connect a model, watch every decision, and keep the key on the server.</p>
        <div className="mt-14 grid gap-10 md:grid-cols-3">
          {[
            { icon: EyeIcon, title: "Watch the agent work", body: "The test chat sits next to the canvas. Tokens stream in. Each tool call shows what went in and what came back." },
            { icon: GitBranchIcon, title: "Put a rule in front of the model", body: "A router sends the message down one branch. The prompt, the model, and the tool limit live on the node." },
            { icon: ShieldCheckIcon, title: "Keep the key on the server", body: "The browser talks to your app. The app talks to Claude. HTTP tools refuse private-network targets." },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="border-t pt-5">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-[#ffbcca] text-[#212121]">
                <Icon className="size-5" />
              </span>
              <h3 className="mt-4 text-lg font-medium">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="bg-muted/70 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="max-w-3xl text-4xl font-medium tracking-tight text-balance sm:text-6xl">The graph is the documentation.</h2>
          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {[
              { icon: TagIcon, title: "Nodes you can name", body: "Every agent, tool, and branch has a label. Someone else can read the canvas without a handover doc." },
              { icon: TriangleAlertIcon, title: "Errors on the node", body: "Validation runs on the graph before you rely on a chat that fails halfway through a tool loop." },
              { icon: BracesIcon, title: "Saved as JSON", body: "The canvas writes one graph. Editing an agent does not change the template it came from." },
            ].map(({ icon: Icon, title, body }) => (
              <div key={title}>
                <span className="inline-flex size-10 items-center justify-center rounded-xl bg-white text-foreground shadow-sm dark:bg-[#2a2a2a]">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-4 text-lg font-medium">{title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 lg:grid-cols-2">
        <div>
          <h2 className="text-4xl font-medium tracking-tight text-balance sm:text-6xl">Ship the agent. Still see the run.</h2>
          <p className="mt-5 text-muted-foreground">Replay the conversation in the test chat. The tool trace is on the message, not in a log you have to go find.</p>
          <ul className="mt-6 grid gap-3 text-sm">
            <li className="flex items-center gap-2"><EyeIcon className="size-4 text-brand" /> Stream the answer while the graph is still running.</li>
            <li className="flex items-center gap-2"><WrenchIcon className="size-4 text-brand" /> Read the tool input and the tool output on the same card.</li>
            <li className="flex items-center gap-2"><MessageSquareIcon className="size-4 text-brand" /> Change the prompt, save, and ask again.</li>
          </ul>
        </div>
        <Image
          src="/marketing/workspace.jpg"
          alt="A person reviewing an agent graph on a monitor"
          width={1200}
          height={720}
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="aspect-video w-full rounded-[28px] object-cover"
        />
      </section>
      <section className="mx-auto max-w-6xl px-4 pb-8">
        <h2 className="max-w-3xl text-4xl font-medium tracking-tight text-balance sm:text-5xl">What you get on day one.</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {PILLARS.map((pillar, index) => {
            const Icon = PILLAR_ICONS[index] ?? WorkflowIcon;
            return (
              <FeatureCard
                key={pillar.title}
                index={index}
                as="h3"
                icon={<Icon />}
                title={pillar.title}
                body={pillar.body}
                action={{ href: "/sign-up", label: "Get started" }}
                more={{ href: "/features", label: "Learn more" }}
              />
            );
          })}
        </div>
      </section>
      <CtaBand
        title="Build the agent the way you think."
        body="Sign up, pick a template or start blank, and run it in the chat."
      />
    </>
  );
}
