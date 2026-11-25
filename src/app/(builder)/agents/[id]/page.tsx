import { Loader2Icon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgentBuilder } from "@/components/builder/agent-builder";
import { getAgentForUser } from "@/lib/agents/data";
import { createDefaultGraph } from "@/lib/agents/defaults";
import { parseAgentGraph } from "@/lib/agents/schema";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Builder" };

/** Loads the agent for the signed-in user. Reads params + session, so it streams behind
   Suspense. */
async function BuilderLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const agent = await getAgentForUser(user.id, id);
  if (!agent) notFound();

  const graph = parseAgentGraph(agent.graph) ?? createDefaultGraph();
  return (
    <AgentBuilder
      agent={{ id: agent.id, name: agent.name, description: agent.description, favorite: agent.favorite, published: agent.published }}
      initialGraph={graph}
    />
  );
}

function BuilderSkeleton() {
  return (
    <div className="flex h-dvh flex-col">
      <div className="h-12 border-b" />
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        <Loader2Icon className="mr-2 size-4 animate-spin" /> Loading builder…
      </div>
    </div>
  );
}

export default function AgentBuilderPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<BuilderSkeleton />}>
      <BuilderLoader params={params} />
    </Suspense>
  );
}
