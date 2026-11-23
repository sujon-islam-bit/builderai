import type { Metadata } from "next";
import { CtaBand, PageIntro } from "@/components/marketing/blocks";
import { FeatureCard } from "@/components/marketing/feature-card";
import { USE_CASES } from "@/lib/marketing";

export const metadata: Metadata = {
  title: "Use cases",
  description: "Example BuilderAI graphs for support routing, research, pull-request review, and weather questions.",
  alternates: { canonical: "/use-cases" },
};

export default function UseCasesPage() {
  return (
    <>
      <PageIntro
        eyebrow="Use cases"
        title="Four jobs the canvas already covers."
        body="Each one is a template in the app. Open it, change the prompt, and run it in the chat."
      />
      <section className="mx-auto grid max-w-6xl gap-6 px-4 pb-8 md:grid-cols-2">
        {USE_CASES.map((item, index) => (
          <FeatureCard
            key={item.id}
            id={item.id}
            index={index}
            eyebrow={item.role}
            title={item.title}
            body={item.body}
            chips={item.steps}
            action={{ href: item.href, label: "Open the template" }}
            more={{ href: `/case-studies#${item.id}`, label: "Learn more" }}
          />
        ))}
      </section>
      <CtaBand title="Pick a job. The graph is already there." body="Templates copy into your account. Your edits stay on your copy." />
    </>
  );
}
