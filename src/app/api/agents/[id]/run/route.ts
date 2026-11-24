import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getAgentForUser } from "@/lib/agents/data";
import { agentGraphSchema, parseAgentGraph } from "@/lib/agents/schema";
import { prisma } from "@/lib/prisma";
import type { RunEvent } from "@/lib/runtime/events";
import { runAgentGraph } from "@/lib/runtime/run";
import { applyRunEvent, EMPTY_REPLY_CONTENT, emptyTranscript, FAILED_RUN_CONTENT } from "@/lib/runtime/transcript";
import { getCurrentUser } from "@/lib/session";

/** Hard ceiling for a single run, on top of the graph's recursion limit. */
const RUN_TIMEOUT_MS = 5 * 60 * 1000;
const HEARTBEAT_MS = 15_000;
const HISTORY_MESSAGES = 40;
/** Simple abuse guard: every run spends the server's Anthropic credits. */
const MAX_CONCURRENT_RUNS_PER_USER = 3;

// Per-process counter (use Redis or similar when running several instances).
const globalForRuns = globalThis as unknown as { builderAiActiveRuns?: Map<string, number> };
const activeRuns = (globalForRuns.builderAiActiveRuns ??= new Map<string, number>());

/** Check and take a run slot in one synchronous step, so parallel requests can't all slip
past the limit. */
function reserveRunSlot(userId: string): boolean {
  const active = activeRuns.get(userId) ?? 0;
  if (active >= MAX_CONCURRENT_RUNS_PER_USER) return false;
  activeRuns.set(userId, active + 1);
  return true;
}

function releaseRunSlot(userId: string) {
  const remaining = (activeRuns.get(userId) ?? 1) - 1;
  if (remaining > 0) activeRuns.set(userId, remaining);
  else activeRuns.delete(userId);
}

const runRequestSchema = z.object({
  message: z.string().trim().min(1, "Message is required").max(20_000),
  conversationId: z.string().min(1).nullish(),
  /** The builder sends its current (possibly unsaved) canvas so you can test edits
  immediately. */
  graph: agentGraphSchema.optional(),
});

function jsonError(status: number, error: string) {
  return Response.json({ error }, { status });
}

/**
 * POST /api/agents/:id/run — run an agent and stream RunEvents as Server-Sent Events.
 *
 * All AI execution happens here on the server; the browser only ever sees
 * the event stream, never the Anthropic API key.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in");

  // Reserve the slot before any other await. Every early return below releases it
  // (see `finally`); once the stream starts, the stream releases it when the run ends.
  if (!reserveRunSlot(user.id)) {
    return jsonError(429, "Too many runs in progress. Wait for one to finish and try again.");
  }
  let handedToStream = false;

  try {
    const { id } = await params;
    const body = runRequestSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return jsonError(400, body.error.issues[0]?.message ?? "Invalid request");

    const agent = await getAgentForUser(user.id, id);
    if (!agent) return jsonError(404, "Agent not found");

    const graph = body.data.graph ?? parseAgentGraph(agent.graph);
    if (!graph) return jsonError(422, "This agent's saved graph is invalid. Open it in the builder and save again.");

    // Find or create the conversation, then load its recent text history.
    let conversation = body.data.conversationId
      ? await prisma.conversation.findFirst({ where: { id: body.data.conversationId, agentId: agent.id, userId: user.id } })
      : null;
    conversation ??= await prisma.conversation.create({
      data: { agentId: agent.id, userId: user.id, title: body.data.message.slice(0, 80) },
    });

    const previous = await prisma.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "desc" },
      take: HISTORY_MESSAGES,
    });
    const history = previous.reverse().map((m) => ({ role: m.role, content: m.content }));

    // Save the user's message.
    await prisma.message.create({
      data: { conversationId: conversation.id, role: "user", content: body.data.message },
    });

    const conversationId = conversation.id;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(RUN_TIMEOUT_MS)]);
    const encoder = new TextEncoder();
    const userId = user.id;

    // From here on the stream owns the slot (its `start` runs immediately and always releases it).
    handedToStream = true;
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        const write = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            closed = true; // client went away
          }
        };
        const send = (event: RunEvent) => write(`data: ${JSON.stringify(event)}\n\n`);
        // SSE comment lines keep proxies from closing an idle connection during long tool calls.
        const heartbeat = setInterval(() => write(": ping\n\n"), HEARTBEAT_MS);

        let transcript = emptyTranscript();
        const record = (event: RunEvent) => {
          transcript = applyRunEvent(transcript, event);
          send(event);
        };

        try {
          send({ type: "run_start", conversationId });

          const run = runAgentGraph({
            graph,
            input: body.data.message,
            conversationId,
            history,
            signal,
            timeoutMs: RUN_TIMEOUT_MS,
          });
          let step = await run.next();
          while (!step.done) {
            record(step.value);
            step = await run.next();
          }
          const result = step.value;

          // Persist the assistant turn (text for memory fallback, transcript for UI replay).
          // A successful run's reply is the last agent's answer; a failed or stopped run keeps
          // whatever text was streamed. Never save an empty reply: it would break the history
          // the next turns are rebuilt from.
          const streamedText = transcript.parts.flatMap((p) => (p.kind === "text" ? [p.text] : [])).join("\n\n");
          const replyText = result.ok ? result.output : streamedText;
          const content = replyText.trim() ? replyText : result.ok ? EMPTY_REPLY_CONTENT : FAILED_RUN_CONTENT;
          const saved = await prisma.message.create({
            data: {
              conversationId,
              role: "assistant",
              content,
              trace: transcript as unknown as Prisma.InputJsonValue,
            },
          });
          await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
          send({ type: "done", output: content, conversationId, messageId: saved.id });
        } catch (error) {
          console.error("[run] unexpected error", error);
          const message = error instanceof Error ? error.message : "Unexpected server error";
          send({ type: "error", message });
        } finally {
          clearInterval(heartbeat);
          releaseRunSlot(userId);
          closed = true;
          try {
            controller.close();
          } catch {
            // already closed
          }
        }
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } finally {
    if (!handedToStream) {
      releaseRunSlot(user.id);
    }
  }
}
