"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { computeNextRun, isValidTimezone } from "@/lib/triggers/engine";

const triggerSchema = z.object({
  agentId: z.string().min(1),
  input: z.string().trim().min(1, "Write the message the agent runs with.").max(20_000),
  timeOfDay: z.string().regex(/^\d{2}:\d{2}$/, "Pick a time."),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7),
  timezone: z.string().min(1).max(80),
});

export type TriggerActionState = { ok: boolean; message: string };

function validateSchedule(input: z.infer<typeof triggerSchema>): string | null {
  const [h, m] = input.timeOfDay.split(":").map(Number);
  if (h > 23 || m > 59) return "Pick a valid time.";
  if (!isValidTimezone(input.timezone)) return "That time zone is not recognized.";
  return null;
}

/** Create a schedule trigger for one of the signed-in user's agents. */
export async function createTrigger(input: z.infer<typeof triggerSchema>): Promise<TriggerActionState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Not signed in." };
  const parsed = triggerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const scheduleError = validateSchedule(parsed.data);
  if (scheduleError) return { ok: false, message: scheduleError };

  const agent = await prisma.agent.findFirst({ where: { id: parsed.data.agentId, userId: user.id }, select: { id: true } });
  if (!agent) return { ok: false, message: "Agent not found." };

  const draft = {
    timeOfDay: parsed.data.timeOfDay,
    daysOfWeek: [...new Set(parsed.data.daysOfWeek)].sort(),
    timezone: parsed.data.timezone,
  };
  await prisma.agentTrigger.create({
    data: {
      userId: user.id,
      agentId: agent.id,
      input: parsed.data.input,
      enabled: true,
      ...draft,
      nextRunAt: computeNextRun(draft, new Date()),
    },
  });
  revalidatePath("/settings");
  return { ok: true, message: "Automation saved — it will run on your schedule." };
}

/** Turn a trigger on or off. Turning it on re-arms it from now and clears any pause. */
export async function setTriggerEnabled(id: string, enabled: boolean): Promise<TriggerActionState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Not signed in." };
  const trigger = await prisma.agentTrigger.findFirst({ where: { id, userId: user.id } });
  if (!trigger) return { ok: false, message: "Automation not found." };
  await prisma.agentTrigger.update({
    where: { id: trigger.id },
    data: enabled
      ? { enabled: true, pausedReason: null, lastStatus: null, nextRunAt: computeNextRun(trigger, new Date()) }
      : { enabled: false },
  });
  revalidatePath("/settings");
  return { ok: true, message: enabled ? "Automation is on." : "Automation is off." };
}

/** Delete a trigger for good. Past runs stay in Executions. */
export async function deleteTrigger(id: string): Promise<TriggerActionState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Not signed in." };
  const trigger = await prisma.agentTrigger.findFirst({ where: { id, userId: user.id }, select: { id: true } });
  if (!trigger) return { ok: false, message: "Automation not found." };
  await prisma.agentTrigger.delete({ where: { id: trigger.id } });
  revalidatePath("/settings");
  return { ok: true, message: "Automation deleted." };
}
