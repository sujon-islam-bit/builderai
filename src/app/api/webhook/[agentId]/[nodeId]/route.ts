import { parseAgentGraph } from "@/lib/agents/schema";
import { prisma } from "@/lib/prisma";
import { runPublicTrigger } from "@/lib/triggers/public-run";

/**
 * Public webhook endpoint — the URL a Webhook node shows in its settings.
 * Any HTTP caller can fire it (that is what a webhook is); the workflow
 * only runs when it is published and enabled, spends 1 of the owner's
 * credits, and answers with the run's output as JSON.
 */

async function handle(request: Request, context: { params: Promise<{ agentId: string; nodeId: string }> }) {
  const { agentId, nodeId } = await context.params;

  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    select: { graph: true },
  });
  const graph = agent ? parseAgentGraph(agent.graph) : null;
  const node = graph?.nodes.find((n) => n.id === nodeId);
  if (!node || node.type !== "webhook") {
    return Response.json({ error: "This webhook could not be found." }, { status: 404 });
  }
  if (node.data.method !== request.method) {
    return Response.json(
      { error: `This webhook expects ${node.data.method}, not ${request.method}.` },
      { status: 405 },
    );
  }

  let input: string;
  if (request.method === "GET") {
    const query = Object.fromEntries(new URL(request.url).searchParams.entries());
    input = Object.keys(query).length > 0 ? JSON.stringify(query) : "";
  } else {
    const raw = await request.text().catch(() => "");
    input = raw.slice(0, 20_000);
  }

  const run = await runPublicTrigger({ agentId, nodeId, kind: "webhook", input });
  if (!run.ok) return Response.json({ error: run.error }, { status: run.status });
  if (run.result.status === "waiting") {
    return Response.json(
      { ok: true, status: "waiting", message: "The run is waiting for the owner's approval." },
      { status: 202 },
    );
  }
  return Response.json({ ok: run.result.ok, status: run.result.status, output: run.result.output });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
