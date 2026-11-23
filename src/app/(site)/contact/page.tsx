import { BotIcon, BuildingIcon, WrenchIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/marketing/blocks";
import { FeatureCard } from "@/components/marketing/feature-card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Contact",
  description: "Start building in BuilderAI, or read what the app does not include yet.",
  alternates: { canonical: "/contact" },
};

const PATHS = [
  { icon: BotIcon, title: "Build an agent", body: "Sign up, open the dashboard, and start blank or from a template.", href: "/sign-up" },
  { icon: WrenchIcon, title: "See the tools", body: "Calculator, web search, weather, the clock, and HTTP.", href: "/integrations" },
  { icon: BuildingIcon, title: "See what is missing", body: "SSO, shared projects, and a large app catalog are not built.", href: "/enterprise" },
];

export default function ContactPage() {
  return (
    <>
      <PageIntro
        eyebrow="Contact"
        title="The way to start is to sign up."
        body="There is no sales inbox wired up. If you want the canvas, create an account. If you wanted a control the app does not have, the enterprise page lists those gaps."
      >
        <Button className="h-11 rounded-full px-5" asChild>
          <Link href="/sign-up">Create an account</Link>
        </Button>
        <Button variant="outline" className="h-11 rounded-full px-5" asChild>
          <Link href="/enterprise">Read the gaps</Link>
        </Button>
      </PageIntro>
      <section className="mx-auto grid max-w-3xl gap-6 px-4 pb-20">
        {PATHS.map(({ icon: Icon, title, body, href }, index) => (
          <FeatureCard key={title} index={index} href={href} icon={<Icon />} title={title}
            body={body} />
        ))}
      </section>
    </>
  );
}
