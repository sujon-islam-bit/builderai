import type { Metadata } from "next";
import { BotIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { OverviewHeader } from "@/components/home/overview-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Agents" };

/**
 * The Agents tab of the Overview (n8n's Agents Preview). The standalone
 * agent builder is its own clone phase; until it lands, this tab shows
 * n8n's empty state with the create button honestly marked Soon, and
 * points at the working way to build agents today (Build with AI).
 */
export default function AgentsPage() {
  return (
    <>
      <Suspense fallback={<Skeleton className="m-6 h-40 rounded-xl" />}>
        <OverviewHeader active="agents" />
      </Suspense>
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <div className="rounded-xl border border-dashed p-10 text-center">
          <BotIcon className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-medium">Create your first agent</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Agents automate tasks and answer questions using your connected tools and data. The standalone agent builder is on its way — until
            then, you can already build full agents by describing them in Build with AI.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button disabled className="bg-foreground text-background">
              Create agent
              <span className="ml-1 rounded-full bg-background/20 px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase">Soon</span>
            </Button>
            <Button asChild variant="outline">
              <Link href="/build">Build with AI instead</Link>
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
