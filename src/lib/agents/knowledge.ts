import "server-only";

import { prisma } from "@/lib/prisma";

/**
 * A standalone agent's Knowledge files as one text block for run-time
 * injection (see RunOptions.knowledgeText). Lives outside the actions file
 * so API routes can use it without exposing it as a server action.
 */
export async function getAgentKnowledgeText(agentId: string): Promise<string> {
  const rows = await prisma.agentKnowledge.findMany({
    where: { agentId },
    orderBy: { createdAt: "asc" },
    select: { name: true, content: true },
  });
  if (rows.length === 0) return "";
  const parts = rows.map((r) => `--- ${r.name} ---\n${r.content}`);
  return `\n\nKnowledge the user gave you (use it when it is relevant):\n${parts.join("\n\n")}`.slice(0, 60_000);
}
