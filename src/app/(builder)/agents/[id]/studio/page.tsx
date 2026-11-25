import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgentStudio } from "@/components/agents/agent-studio";
import { Skeleton } from "@/components/ui/skeleton";
import { getStudioAgent } from "@/lib/actions/agents-studio";
import { getAgentForUser } from "@/lib/agents/data";
import { parseAgentGraph } from "@/lib/agents/schema";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Agent studio" };

/**
 * The standalone Agents builder (n8n's Agents product): chat on the left,
 * configuration on the right. Lives beside the canvas editor for the same
 * agent row; kind must be "agent".
 */
export default function StudioPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="m-6 h-[80vh] rounded-xl" />}>
      <StudioLoader params={params} />
    </Suspense>
  );
}

async function StudioLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const [studio, row] = await Promise.all([getStudioAgent(id), getAgentForUser(user.id, id)]);
  if (!studio.ok || !row) notFound();
  const graph = parseAgentGraph(row.graph);
  if (!graph) notFound();
  return <AgentStudio initial={studio.data} graph={graph} />;
}
