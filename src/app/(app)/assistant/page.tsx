import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Assistant",
  robots: { index: false, follow: false },
};

/** The session is request data, so it streams in behind Suspense. */
async function Welcome() {
  const user = await requireUser();
  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user.name || "there"}</h1>
      <p className="mt-2 text-muted-foreground">Your agents and your chats will live here.</p>
    </div>
  );
}

export default function AssistantPage() {
  return (
    <Suspense fallback={<div className="h-[calc(100svh-3.5rem)]" />}>
      <Welcome />
    </Suspense>
  );
}
