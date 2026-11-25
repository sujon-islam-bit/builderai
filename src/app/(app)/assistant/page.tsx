import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { confirmCreditPurchase } from "@/lib/billing";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Assistant",
  robots: { index: false, follow: false },
};

type AssistantSearchParams = Promise<{ credits?: string; session_id?: string }>;

/**
 * The old course Assistant page is retired (n8n has ONE main chat — the
 * builder). Agent conversations live inside each agent's editor (Chat
 * panel). This route only keeps old links and the credit-pack checkout
 * return working, then sends everyone to the build chat.
 */
async function AssistantRedirect({ searchParams }: { searchParams: AssistantSearchParams }) {
  await connection();
  const { credits, session_id: sessionId } = await searchParams;
  if (credits === "success" && sessionId) {
    const user = await requireUser();
    await confirmCreditPurchase(user.id, sessionId).catch(() => false);
  }
  redirect("/build");
  return null;
}

export default function AssistantPage({ searchParams }: { searchParams: AssistantSearchParams }) {
  return (
    <Suspense fallback={null}>
      <AssistantRedirect searchParams={searchParams} />
    </Suspense>
  );
}
