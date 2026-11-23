import { GlobeIcon, ShieldCheckIcon, WrenchIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CtaBand, PageIntro } from "@/components/marketing/blocks";
import { FeatureCard } from "@/components/marketing/feature-card";
import { Button } from "@/components/ui/button";
import { IN_THE_APP, NOT_BUILT } from "@/lib/marketing";

export const metadata: Metadata = {
  title: "Enterprise",
  description: "What BuilderAI already does for a careful rollout, and the enterprise controls that are not built yet.",
  alternates: { canonical: "/enterprise" },
};

const GOVERN = [
  {
    icon: WrenchIcon,
    title: "Which tools exist",
    body: "An agent only receives tools you wired to it. Disconnect a node and the model cannot call it.",
  },
  {
    icon: ShieldCheckIcon,
    title: "Where secrets live",
    body: "The Claude key is a server environment variable. HTTP header values are stored with the agent on the server, not in the browser.",
  },
  {
    icon: GlobeIcon,
    title: "Where requests may go",
    body: "The HTTP tool blocks private and local addresses so a prompt cannot point the server at your network.",
  },
];

export default function EnterprisePage() {
  return (
    <>
      <PageIntro
        eyebrow="Enterprise"
        title="Control starts with a graph you can read."
        body="A team can already see which tools an agent may call, because those tools are nodes. SSO, audit logs, and environment splits are not in this app."
      >
        <Button className="h-11 rounded-full px-5" asChild>
          <Link href="/contact">Talk to us</Link>
        </Button>
      </PageIntro>
      <section className="mx-auto grid max-w-6xl gap-6 px-4 pb-8 md:grid-cols-2">
        <FeatureCard
          title="In the product"
          body="These controls are already on the canvas."
          chips={IN_THE_APP}
          action={{ href: "/features", label: "See the product" }}
          more={{ href: "/contact", label: "Learn more" }}
        />
        <FeatureCard
          index={1}
          mark="dash"
          title="Not built"
          body="SSO, audit logs, and environment splits are not in this app."
          chips={NOT_BUILT}
          action={{ href: "/contact", label: "Ask about a gap" }}
        />
      </section>
      <section className="mx-auto max-w-3xl px-4 py-8">
        <h2 className="text-2xl font-semibold tracking-tight">What you can govern today</h2>
        <div className="mt-6 grid gap-6">
          {GOVERN.map(({ icon: Icon, title, body }, index) => (
            <FeatureCard
              key={title}
              index={index}
              as="h3"
              icon={<Icon />}
              title={title}
              body={body}
              more={{ href: "/contact", label: "Talk to us" }}
            />
          ))}
        </div>
      </section>
      <CtaBand title="Need a control this app does not have?" body="Say which one on the contact page. It is a request, not a sales checkout." />
    </>
  );
}
