"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { encryptSecret, isByokProvider } from "@/lib/byok";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

const saveSchema = z.object({
  provider: z.string(),
  model: z.string().trim().max(120).optional().default(""),
  /** Empty = keep the saved key (the form never receives the real one back). */
  apiKey: z.string().trim().max(400).optional().default(""),
  enabled: z.boolean(),
});

export type ByokActionState = { ok: boolean; message: string };

/** Save the signed-in user's own provider key (BYOK). The key is encrypted before it is stored. */
export async function saveByok(input: z.infer<typeof saveSchema>): Promise<ByokActionState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Not signed in." };
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the form and try again." };
  const { provider, model, apiKey, enabled } = parsed.data;
  if (!isByokProvider(provider)) return { ok: false, message: "Pick a provider." };

  const existing = await prisma.user.findUnique({ where: { id: user.id }, select: { byokKey: true } });
  if (enabled && !apiKey && !existing?.byokKey) {
    return { ok: false, message: "Paste your API key first, then turn BYOK on." };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      byokProvider: provider,
      byokModel: model || null,
      byokEnabled: enabled,
      ...(apiKey ? { byokKey: encryptSecret(apiKey) } : {}),
    },
  });
  revalidatePath("/settings");
  return { ok: true, message: enabled ? "BYOK is on — your runs now use your own key and spend no credits." : "Saved." };
}

/** Forget the saved key entirely and turn BYOK off. */
export async function removeByok(): Promise<ByokActionState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Not signed in." };
  await prisma.user.update({
    where: { id: user.id },
    data: { byokKey: null, byokEnabled: false },
  });
  revalidatePath("/settings");
  return { ok: true, message: "Your key was removed. Your runs use credits again." };
}
