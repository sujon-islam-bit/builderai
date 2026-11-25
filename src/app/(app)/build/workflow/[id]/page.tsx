import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WorkflowAssistant } from "@/components/build/workflow-assistant";
import { Skeleton } from "@/components/ui/skeleton";
import { parseAgentGraph } from "@/lib/agents/schema";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Assistant",
  robots: { index: false, follow: false },
};

type Params = Promise<{ id: string }>;

/**
 * Item 12 — the split-view assistant for one workflow: chat on the left,
 * the live canvas on the right. Opened from the editor's "Open in
 * Assistant" button.
 */
async function SplitAssistant({ params }: { params: Params }) {
  const { id } = await params;
  const user = await requireUser();
  const agent = await prisma.agent.findFirst({
    where: { id, userId: user.id },
    select: { id: true, name: true, published: true, graph: true },
  });
  if (!agent) notFound();
  const graph = parseAgentGraph(agent.graph);
  if (!graph) notFound();
  return (
    <WorkflowAssistant
      agentId={agent.id}
      initialName={agent.name}
      initialPublished={agent.published}
      initialGraph={graph}
    />
  );
}

export default function WorkflowAssistantPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Skeleton className="m-6 h-96 rounded-xl" />}>
      <SplitAssistant params={params} />
    </Suspense>
  );
}
