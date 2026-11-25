import "server-only";

import type { AgentTrigger, Prisma } from "@/generated/prisma/client";
import { getAgentKnowledgeText } from "@/lib/agents/knowledge";
import { parseAgentGraph } from "@/lib/agents/schema";
import { parkApproval } from "@/lib/approvals";
import { chargeCredit, refundCredit, reserveCredit, type CreditReservation } from "@/lib/billing";
import { getByokClient } from "@/lib/byok";
import { getAdminSettings } from "@/lib/admin/settings";
import { sendNotificationEmail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { runAgentGraph } from "@/lib/runtime/run";
import { applyRunEvent, EMPTY_REPLY_CONTENT, emptyTranscript, FAILED_RUN_CONTENT } from "@/lib/runtime/transcript";
import type { RunEvent } from "@/lib/runtime/events";
import { createRunRecorder } from "@/lib/runs/steps";

/**
 * Schedule triggers (customization phase). The user picks the time and the
 * days — nothing is hard-coded. A tiny external pinger calls
 * POST /api/triggers/tick every few minutes; the tick fires whatever is due.
 *
 * Billing rule (Sujon, 2026-11-24): a triggered run spends credits exactly
 * like a manual run. At zero the trigger PAUSES itself (never negative) and
 * the user is emailed. BYOK agents run on the user's key instead.
 */

const RUN_TIMEOUT_MS = 5 * 60 * 1000;

// ─── Next-run calculation ────────────────────────────────────────────────────

type LocalParts = { year: number; month: number; day: number; hour: number; minute: number; second: number; weekday: number };

function localParts(date: Date, timeZone: string): LocalParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    second: Number(get("second")),
    weekday,
  };
}

/** The UTC instant of a wall-clock time in a time zone (one offset pass; a
 * DST switch day can be off by an hour — acceptable for v1). */
function zonedTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  const local = localParts(new Date(guess), timeZone);
  const asLocalUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
  return new Date(guess - (asLocalUtc - guess));
}

/** The next fire time strictly after `from`, in the trigger's own time zone. */
export function computeNextRun(
  trigger: Pick<AgentTrigger, "timeOfDay" | "daysOfWeek" | "timezone">,
  from: Date,
): Date {
  const [hour, minute] = trigger.timeOfDay.split(":").map((n) => Number(n) || 0);
  const days = trigger.daysOfWeek ?? [];
  for (let offset = 0; offset < 9; offset++) {
    const probe = new Date(from.getTime() + offset * 24 * 60 * 60 * 1000);
    const local = localParts(probe, trigger.timezone);
    if (days.length > 0 && !days.includes(local.weekday)) continue;
    const candidate = zonedTimeToUtc(local.year, local.month, local.day, hour, minute, trigger.timezone);
    if (candidate.getTime() > from.getTime()) return candidate;
  }
  // Unreachable in practice (9 days always contain a matching day).
  return new Date(from.getTime() + 24 * 60 * 60 * 1000);
}

export function isValidTimezone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

// ─── Firing ──────────────────────────────────────────────────────────────────

async function pauseTrigger(trigger: AgentTrigger, reason: string, email?: { to: string; agentName: string }) {
  await prisma.agentTrigger.update({
    where: { id: trigger.id },
    data: { enabled: false, lastStatus: "paused", pausedReason: reason, lastRunAt: new Date() },
  });
  if (email) {
    await sendNotificationEmail(
      email.to,
      `Your automation for "${email.agentName}" has paused`,
      `Hi,\n\nYour scheduled automation for the agent "${email.agentName}" has paused itself because your credits ran out. Triggered runs spend credits just like manual runs, and an automation never lets your balance go below zero.\n\nTop up credits or turn on your own API key (BYOK) in Settings, then switch the automation back on:\n${(process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "")}/settings\n\nThanks,\nThe BuilderAI team`,
    ).catch((error: unknown) => console.error("[triggers] pause email failed", error));
  }
}

/** Run one due trigger to completion. The caller (tick) has already claimed
 * it by advancing nextRunAt, so a slow run can't be fired twice. */
export async function executeTrigger(trigger: AgentTrigger): Promise<"success" | "error" | "paused" | "skipped" | "waiting"> {
  const [agent, userRow, adminSettings] = await Promise.all([
    prisma.agent.findUnique({ where: { id: trigger.agentId } }),
    prisma.user.findUnique({ where: { id: trigger.userId }, select: { plan: true, role: true, suspended: true, email: true, agentsEnabled: true } }),
    getAdminSettings(),
  ]);

  if (!agent || agent.userId !== trigger.userId) {
    await pauseTrigger(trigger, "agent-missing");
    return "paused";
  }
  // Settings → Agents toggle: scheduled standalone-agent runs skip while off
  // (the trigger itself is left enabled; it resumes when Agents are back on).
  if (agent.kind === "agent" && userRow && !userRow.agentsEnabled) {
    return "skipped";
  }
  if (!userRow || userRow.suspended) {
    await pauseTrigger(trigger, "account-suspended");
    return "paused";
  }
  if (agent.disabled) {
    await pauseTrigger(trigger, "agent-disabled");
    return "paused";
  }
  if (!agent.published) {
    await pauseTrigger(trigger, "agent-unpublished");
    return "paused";
  }
  const isStaff = userRow.role === "owner" || userRow.role === "support";
  if (adminSettings.maintenanceMode && !isStaff) return "skipped";

  const graph = parseAgentGraph(agent.graph);
  if (!graph) {
    await pauseTrigger(trigger, "agent-invalid");
    return "paused";
  }

  const plan = userRow.plan === "pro" ? "pro" : "free";
  const toolFilter = (toolId: string) => {
    const gate = adminSettings.tools[toolId];
    if (!gate) return true;
    if (!gate.enabled) return false;
    return plan === "pro" ? gate.pro : gate.free;
  };

  const byokClient = await getByokClient(trigger.userId);
  let reservation: CreditReservation | null = null;
  if (!byokClient) {
    const reserved = await reserveCredit(trigger.userId);
    if (!reserved.ok) {
      await pauseTrigger(trigger, "credits", { to: userRow.email, agentName: agent.name });
      return "paused";
    }
    reservation = reserved.reservation;
  }

  const conversation = await prisma.conversation.create({
    data: { agentId: agent.id, userId: trigger.userId, title: `⏰ ${agent.name}`.slice(0, 80) },
  });
  const runRow = await prisma.run.create({
    data: {
      userId: trigger.userId,
      agentId: agent.id,
      agentName: agent.name,
      conversationId: conversation.id,
      trigger: "schedule",
      status: "running",
      input: trigger.input,
      steps: [],
    },
    select: { id: true },
  });

  const startedAtMs = Date.now();
  const recorder = createRunRecorder(startedAtMs);
  let transcript = emptyTranscript();
  const record = (event: RunEvent) => {
    transcript = applyRunEvent(transcript, event);
    recorder.add(event);
  };

  let creditSettled = false;
  try {
const knowledgeText = agent.kind === "agent" ? await getAgentKnowledgeText(agent.id) : "";
    const run = runAgentGraph({
    userId: trigger.userId,
projectId: agent.projectId,
      graph,
      input: trigger.input,
      conversationId: conversation.id,
      history: [],
      signal: AbortSignal.timeout(RUN_TIMEOUT_MS),
      timeoutMs: RUN_TIMEOUT_MS,
      toolFilter,
      maxToolCallsPerRun: adminSettings.limits.maxToolCallsPerRun,
            ...(knowledgeText ? { knowledgeText } : {}),
      ...(byokClient ? { anthropic: byokClient } : {}),
    });
    let step = await run.next();
    while (!step.done) {
      record(step.value);
      step = await run.next();
    }
    const result = step.value;

    const streamedText = transcript.parts.flatMap((p) => (p.kind === "text" ? [p.text] : [])).join("\n\n");

    // A Human Approval step paused the run: park it in the Inbox and keep
    // the credit reservation open until the decision finishes the run.
    if (result.waiting) {
      await prisma.message.create({
        data: { conversationId: conversation.id, role: "user", content: trigger.input },
      });
      if (streamedText.trim() !== "") {
        await prisma.message.create({
          data: { conversationId: conversation.id, role: "assistant", content: streamedText, trace: transcript as unknown as Prisma.InputJsonValue },
        });
      }
      await parkApproval({
        userId: trigger.userId,
        runId: runRow.id,
        agentId: agent.id,
        agentName: agent.name,
        conversationId: conversation.id,
        trigger: "schedule",
        waiting: result.waiting,
        graph,
        credit: reservation,
        hadReply: streamedText.trim() !== "",
        previewText: streamedText || result.output,
      });
      const waitSummary = recorder.finish();
      await prisma.run.update({
        where: { id: runRow.id },
        data: {
          status: "waiting",
          output: streamedText,
          steps: waitSummary.steps as unknown as Prisma.InputJsonValue,
          inputTokens: waitSummary.inputTokens,
          outputTokens: waitSummary.outputTokens,
          creditsUsed: 0,
        },
      });
      await prisma.agentTrigger.update({
        where: { id: trigger.id },
        data: { lastRunAt: new Date(), lastStatus: "waiting", pausedReason: null },
      });
      creditSettled = true;
      return "waiting";
    }
    const replyText = result.ok ? result.output : streamedText;
    const content = replyText.trim() ? replyText : result.ok ? EMPTY_REPLY_CONTENT : FAILED_RUN_CONTENT;
    await prisma.message.create({
      data: { conversationId: conversation.id, role: "user", content: trigger.input },
    });
    await prisma.message.create({
      data: { conversationId: conversation.id, role: "assistant", content, trace: transcript as unknown as Prisma.InputJsonValue },
    });

    const charged = content !== FAILED_RUN_CONTENT;
    const summary = recorder.finish();
    await Promise.all([
      reservation ? (charged ? chargeCredit(reservation, conversation.id) : refundCredit(reservation)) : Promise.resolve(),
      prisma.run.update({
        where: { id: runRow.id },
        data: {
          status: result.ok ? "success" : result.stopped || summary.stopped ? "stopped" : "error",
          output: charged ? content : "",
          error: result.ok || result.stopped ? null : (summary.error ?? "The run failed."),
          creditsUsed: reservation && charged ? 1 : 0,
          steps: summary.steps as unknown as Prisma.InputJsonValue,
          inputTokens: summary.inputTokens,
          outputTokens: summary.outputTokens,
          finishedAt: new Date(),
          durationMs: Date.now() - startedAtMs,
        },
      }),
    ]);
    creditSettled = true;
    await prisma.agentTrigger.update({
      where: { id: trigger.id },
      data: { lastRunAt: new Date(), lastStatus: result.ok ? "success" : "error", pausedReason: null },
    });
    return result.ok ? "success" : "error";
  } catch (error) {
    console.error("[triggers] run failed", error);
    const summary = recorder.finish();
    await prisma.run
      .update({
        where: { id: runRow.id },
        data: {
          status: "error",
          error: error instanceof Error ? error.message : "The run ended unexpectedly.",
          steps: summary.steps as unknown as Prisma.InputJsonValue,
          inputTokens: summary.inputTokens,
          outputTokens: summary.outputTokens,
          finishedAt: new Date(),
          durationMs: Date.now() - startedAtMs,
        },
      })
      .catch(() => undefined);
    await prisma.agentTrigger.update({
      where: { id: trigger.id },
      data: { lastRunAt: new Date(), lastStatus: "error" },
    });
    return "error";
  } finally {
    if (!creditSettled && reservation) {
      await refundCredit(reservation).catch((refundError: unknown) => console.error("[triggers] credit refund failed", refundError));
    }
  }
}

/** Fire every due trigger (claimed first, then run one by one). */
export async function runDueTriggers(now = new Date()): Promise<{ fired: number; results: Record<string, number> }> {
  const due = await prisma.agentTrigger.findMany({
    where: { enabled: true, nextRunAt: { lte: now } },
    orderBy: { nextRunAt: "asc" },
    take: 10,
  });
  const results: Record<string, number> = {};
  let fired = 0;
  for (const trigger of due) {
    // Claim: advance nextRunAt only if nobody else has touched this row.
    const claim = await prisma.agentTrigger.updateMany({
      where: { id: trigger.id, nextRunAt: trigger.nextRunAt, enabled: true },
      data: { nextRunAt: computeNextRun(trigger, now) },
    });
    if (claim.count === 0) continue;
    fired++;
    const outcome = await executeTrigger(trigger);
    results[outcome] = (results[outcome] ?? 0) + 1;
  }
  return { fired, results };
}
