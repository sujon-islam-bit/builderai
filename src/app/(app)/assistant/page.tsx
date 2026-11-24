import type { Metadata } from "next";
import { Suspense } from "react";
import { AssistantScreen } from "@/components/assistant/assistant-screen";
import { listAgentChoices } from "@/lib/agents/data";
import { confirmCreditPurchase } from "@/lib/billing";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Assistant",
  robots: { index: false, follow: false },
};

type AssistantSearchParams = Promise<{ c?: string; agent?: string; credits?: string; session_id?: string }>;

/** Session and the agent rows are request data, so they stream behind Suspense. */
async function Assistant({ searchParams }: { searchParams: AssistantSearchParams }) {
  const { c, agent: agentParam, credits, session_id: sessionId } = await searchParams;
  const user = await requireUser();
  const creditsAdded = credits === "success" && sessionId ? await confirmCreditPurchase(user.id, sessionId).catch(() => false) : false;
  const [conversation, agents] = await Promise.all([
    c ? prisma.conversation.findFirst({ where: { id: c, userId: user.id }, select: { id: true, agentId: true, title: true } }) : null,
    listAgentChoices(user.id),
  ]);

  // Who answers: the open conversation's agent, else ?agent=<id> (only the user's own agents
  // are in the list), else the newest agent whose saved graph can run, else the newest agent.
  const agent =
    (conversation && agents.find((a) => a.id === conversation.agentId)) ||
    (agentParam && agents.find((a) => a.id === agentParam)) ||
    agents.find((a) => a.ready) ||
    agents[0] ||
    null;
  const openConversation = conversation && agent?.id === conversation.agentId ? conversation : null;

  return (
    <AssistantScreen
      agent={agent ? { id: agent.id, name: agent.name, graph: agent.graph } : null}
      agents={agents.map(({ id, name }) => ({ id, name }))}
      conversationId={openConversation?.id ?? null}
      conversationTitle={openConversation?.title ?? null}
      creditsAdded={creditsAdded}
    />
  );
}

export default function AssistantPage({ searchParams }: { searchParams: AssistantSearchParams }) {
  return (
    <Suspense fallback={<div className="h-[calc(100svh-3.5rem)]" />}>
      <Assistant searchParams={searchParams} />
    </Suspense>
  );
}
