import type { Metadata } from "next";
import { PageIntro } from "@/components/marketing/blocks";
import { FeatureCard } from "@/components/marketing/feature-card";
import { USE_CASES } from "@/lib/marketing";

export const metadata: Metadata = {
  title: "Example builds",
  description: "Walkthroughs of BuilderAI templates. These are product examples, not customer case studies.",
  alternates: { canonical: "/case-studies" },
};

export default function CaseStudiesPage() {
  return (
    <>
      <PageIntro
        eyebrow="Example builds"
        title="How a graph is put together."
        body="There are no customer logos here. Each walkthrough is a template you can copy and run."
      />
      <section className="mx-auto grid max-w-3xl gap-6 px-4 pb-8">
        {USE_CASES.map((item, index) => (
          <FeatureCard
            key={item.id}
            id={item.id}
            index={index}
            eyebrow={`Example ${index + 1}`}
            title={item.title}
            body={item.body}
            chips={item.steps}
            action={{ href: item.href, label: "Use this template" }}
          />
        ))}
      </section>
    </>
  );
}
