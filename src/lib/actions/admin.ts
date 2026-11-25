"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { assistantCredits } from "@/lib/billing";
import { assertAdmin } from "@/lib/admin/guard";
import { logAdminAction } from "@/lib/admin/audit";
import {
  bustSettingsCache,
  getAdminSettings,
  saveAdminSettings,
  type AdminSettings,
} from "@/lib/admin/settings";

export interface ActionResult {
  ok: boolean;
  message: string;
}

function done(message: string): ActionResult {
  revalidatePath("/admin", "layout");
  return { ok: true, message };
}

async function targetUser(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("User not found");
  return user;
}

/* ─── Users ─── */

export async function giveCredits(userId: string, amount: number): Promise<ActionResult> {
  const admin = await assertAdmin();
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, message: "Enter a positive amount." };
  const user = await targetUser(userId);
  await prisma.user.update({
    where: { id: userId },
    data: { bonusCredits: { increment: Math.floor(amount) } },
  });
  await logAdminAction(admin.id, `Gave ${Math.floor(amount)} credits`, user.email, {
    creditDelta: Math.floor(amount),
    targetUserId: userId,
  });
  return done(`${Math.floor(amount)} credits added to ${user.name}.`);
}

export async function removeCredits(userId: string, amount: number): Promise<ActionResult> {
  const admin = await assertAdmin();
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, message: "Enter a positive amount." };
  const user = await targetUser(userId);
  const credits = await assistantCredits(userId);
  const n = Math.floor(amount);
  if (n > credits.remaining) {
    return {
      ok: false,
      message: `${user.name} has ${credits.remaining} credits. Enter ${credits.remaining} or less.`,
    };
  }
  await prisma.user.update({
    where: { id: userId },
    data: { bonusCredits: { decrement: n } },
  });
  await logAdminAction(admin.id, `Removed ${n} credits`, user.email, {
    creditDelta: -n,
    targetUserId: userId,
  });
  return done(`${n} credits removed from ${user.name}.`);
}

export async function setUserPlan(userId: string, plan: string): Promise<ActionResult> {
  const admin = await assertAdmin();
  if (plan !== "free" && plan !== "pro") return { ok: false, message: "Unknown plan." };
  const user = await targetUser(userId);
  await prisma.user.update({ where: { id: userId }, data: { plan } });
  await logAdminAction(admin.id, `Moved to ${plan === "pro" ? "Pro" : "Free"} plan`, user.email, {
    targetUserId: userId,
  });
  return done(`${user.name} is now on the ${plan === "pro" ? "Pro" : "Free"} plan.`);
}

export async function setUserSuspended(userId: string, suspended: boolean): Promise<ActionResult> {
  const admin = await assertAdmin();
  const user = await targetUser(userId);
  if (user.role === "owner") return { ok: false, message: "The owner account cannot be suspended." };
  await prisma.user.update({ where: { id: userId }, data: { suspended } });
  if (suspended) {
    // Kill live sessions so the suspension takes effect immediately.
    await prisma.session.deleteMany({ where: { userId } });
  }
  await logAdminAction(admin.id, suspended ? "Suspended account" : "Reactivated account", user.email, {
    targetUserId: userId,
  });
  return done(suspended ? `${user.name} is suspended.` : `${user.name} is active again.`);
}

/**
 * "Send password reset": this app signs in with email codes, so a reset =
 * clearing the stored password. The user then signs in with an email code
 * and sets a fresh password on the welcome screen.
 */
export async function resetUserPassword(userId: string): Promise<ActionResult> {
  const admin = await assertAdmin();
  const user = await targetUser(userId);
  await prisma.account.updateMany({
    where: { userId, providerId: "credential" },
    data: { password: null },
  });
  await prisma.session.deleteMany({ where: { userId } });
  await logAdminAction(admin.id, "Cleared password (reset)", user.email, { targetUserId: userId });
  return done(`Password cleared for ${user.name}. They sign in with an email code and set a new one.`);
}

export async function deleteUser(userId: string): Promise<ActionResult> {
  const admin = await assertAdmin();
  const user = await targetUser(userId);
  if (user.role === "owner") return { ok: false, message: "The owner account cannot be deleted." };
  await prisma.user.delete({ where: { id: userId } });
  await logAdminAction(admin.id, "Deleted account", user.email);
  return done(`${user.name} deleted.`);
}

/* ─── Agents & templates ─── */

export async function setAgentDisabled(agentId: string, disabled: boolean): Promise<ActionResult> {
  const admin = await assertAdmin();
  const agent = await prisma.agent.findUnique({ where: { id: agentId } });
  if (!agent) return { ok: false, message: "Agent not found." };
  await prisma.agent.update({ where: { id: agentId }, data: { disabled } });
  await logAdminAction(admin.id, disabled ? "Disabled agent" : "Enabled agent", agent.name);
  return done(disabled ? `${agent.name} disabled.` : `${agent.name} enabled.`);
}

export async function setTemplatePublished(templateId: string, name: string, published: boolean): Promise<ActionResult> {
  const admin = await assertAdmin();
  const settings = await getAdminSettings();
  const set = new Set(settings.unpublishedTemplates);
  if (published) set.delete(templateId);
  else set.add(templateId);
  await saveAdminSettings({ unpublishedTemplates: [...set] });
  bustSettingsCache();
  await logAdminAction(admin.id, published ? "Published template" : "Unpublished template", name);
  return done(published ? `${name} is published.` : `${name} is unpublished.`);
}

export async function createCustomTemplate(
  name: string,
  description: string,
  sourceAgentId: string,
): Promise<ActionResult> {
  const admin = await assertAdmin();
  const clean = name.trim();
  if (clean.length < 3) return { ok: false, message: "Give the template a name (3+ characters)." };
  const agent = await prisma.agent.findUnique({ where: { id: sourceAgentId } });
  if (!agent) return { ok: false, message: "Source agent not found." };
  const settings = await getAdminSettings();
  const id =
    clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") +
    "-" +
    Math.random().toString(36).slice(2, 7);
  await saveAdminSettings({
    customTemplates: [
      ...settings.customTemplates,
      { id, name: clean, description: description.trim(), graph: agent.graph },
    ],
  });
  bustSettingsCache();
  await logAdminAction(admin.id, "Created template", clean);
  return done(`Template "${clean}" created from ${agent.name}. It is live on the Templates page.`);
}

export async function deleteCustomTemplate(templateId: string, name: string): Promise<ActionResult> {
  const admin = await assertAdmin();
  const settings = await getAdminSettings();
  await saveAdminSettings({
    customTemplates: settings.customTemplates.filter((t) => t.id !== templateId),
  });
  bustSettingsCache();
  await logAdminAction(admin.id, "Deleted template", name);
  return done(`Template "${name}" deleted.`);
}

/* ─── Settings / tools / moderation ─── */

export async function saveSettings(patch: Partial<AdminSettings>, label: string): Promise<ActionResult> {
  const admin = await assertAdmin();
  // API keys are managed only through setApiKey/removeApiKey below, so a
  // settings save can never overwrite them with a stripped client copy.
  delete patch.apiKeys;
  await saveAdminSettings(patch);
  bustSettingsCache();
  await logAdminAction(admin.id, `Saved ${label}`, "Settings");
  return done("Changes saved.");
}

const API_KEY_PROVIDERS = ["gemini", "claude", "openai"] as const;

export async function setApiKey(provider: string, key: string): Promise<ActionResult> {
  const admin = await assertAdmin();
  if (!API_KEY_PROVIDERS.includes(provider as (typeof API_KEY_PROVIDERS)[number])) {
    return { ok: false, message: "Unknown provider." };
  }
  const clean = key.trim();
  if (clean.length < 10) return { ok: false, message: "That key looks too short — paste the full key." };
  const settings = await getAdminSettings();
  await saveAdminSettings({ apiKeys: { ...settings.apiKeys, [provider]: clean } });
  bustSettingsCache();
  await logAdminAction(admin.id, `Set ${provider} API key`, "Settings");
  return done("API key saved.");
}

export async function removeApiKey(provider: string): Promise<ActionResult> {
  const admin = await assertAdmin();
  if (!API_KEY_PROVIDERS.includes(provider as (typeof API_KEY_PROVIDERS)[number])) {
    return { ok: false, message: "Unknown provider." };
  }
  const settings = await getAdminSettings();
  const next = { ...settings.apiKeys };
  delete next[provider as keyof typeof next];
  await saveAdminSettings({ apiKeys: next });
  bustSettingsCache();
  await logAdminAction(admin.id, `Removed ${provider} API key`, "Settings");
  return done("API key removed.");
}

export async function addBlockedDomain(domain: string): Promise<ActionResult> {
  const admin = await assertAdmin();
  const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
  if (!clean || !clean.includes(".")) return { ok: false, message: "Enter a domain like example.com." };
  const settings = await getAdminSettings();
  if (settings.blockedDomains.includes(clean)) return { ok: false, message: "Already blocked." };
  await saveAdminSettings({ blockedDomains: [...settings.blockedDomains, clean] });
  bustSettingsCache();
  await logAdminAction(admin.id, "Blocked domain", clean);
  return done(`${clean} is blocked for the HTTP tool.`);
}

export async function removeBlockedDomain(domain: string): Promise<ActionResult> {
  const admin = await assertAdmin();
  const settings = await getAdminSettings();
  await saveAdminSettings({ blockedDomains: settings.blockedDomains.filter((d) => d !== domain) });
  bustSettingsCache();
  await logAdminAction(admin.id, "Unblocked domain", domain);
  return done(`${domain} removed from the block list.`);
}

export async function dismissFlag(flagId: string): Promise<ActionResult> {
  const admin = await assertAdmin();
  const settings = await getAdminSettings();
  if (!settings.dismissedFlags.includes(flagId)) {
    await saveAdminSettings({ dismissedFlags: [...settings.dismissedFlags, flagId] });
    bustSettingsCache();
  }
  await logAdminAction(admin.id, "Dismissed flag", flagId);
  return done("Flag dismissed.");
}

/* ─── Team ─── */

export async function inviteAdmin(email: string): Promise<ActionResult> {
  const admin = await assertAdmin();
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user) return { ok: false, message: "No account with that email. They must sign up first." };
  if (user.role === "owner") return { ok: false, message: "That account is already the owner." };
  await prisma.user.update({ where: { id: user.id }, data: { role: "support" } });
  await logAdminAction(admin.id, "Invited admin (Support)", user.email, { targetUserId: user.id });
  return done(`${user.name} is now a Support admin.`);
}

export async function removeAdmin(userId: string): Promise<ActionResult> {
  const admin = await assertAdmin();
  const user = await targetUser(userId);
  if (user.role === "owner") return { ok: false, message: "The owner cannot be removed." };
  await prisma.user.update({ where: { id: userId }, data: { role: "user" } });
  await logAdminAction(admin.id, "Removed admin", user.email, { targetUserId: userId });
  return done(`${user.name} is no longer an admin.`);
}
