"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { requireUser } from "@/lib/session";

const finishAccountSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80, "Use 80 characters or fewer."),
  /** Omitted for people who already have a password or signed in with Google/GitHub. */
  password: z.string().min(8, "Use at least 8 characters.").max(128, "Use 128 characters or fewer.").optional(),
});

function errorCode(error: unknown) {
  if (typeof error !== "object" || !error || !("body" in error)) return undefined;
  const body = (error as { body?: { code?: unknown } }).body;
  return typeof body?.code === "string" ? body.code : undefined;
}

/**
 * Onboarding (/welcome): sets the name and, for email-code accounts, the first password.
 * Returns an error message instead of throwing, so the form can show it.
 */
export async function finishAccount(input: { name: string; password?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireUser();
  const parsed = finishAccountSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };

  const requestHeaders = await headers();
  try {
    // Password first: if it fails, nothing else has changed yet.
    if (parsed.data.password) {
      try {
        await auth.api.setPassword({ body: { newPassword: parsed.data.password }, headers: requestHeaders });
      } catch (error) {
        if (errorCode(error) !== "PASSWORD_ALREADY_SET") throw error;
      }
    }
    if (parsed.data.name !== user.name) {
      await auth.api.updateUser({ body: { name: parsed.data.name }, headers: requestHeaders });
    }
    return { ok: true };
  } catch (error) {
    console.error("[finishAccount]", error);
    return { ok: false, error: error instanceof Error && error.message ? error.message : "Could not save your account. Try again." };
  }
}
