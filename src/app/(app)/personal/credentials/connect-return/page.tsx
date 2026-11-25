import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { encryptSecret } from "@/lib/byok";
import { CONNECT_GOOGLE_CREDENTIAL_TYPE } from "@/lib/connect/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Google connection" };

/**
 * Where the BuilderAI Connect service sends the user back after a Google
 * connection: ?status=connected&provider=google&connection=<id>. The id
 * is all BuilderAI keeps — the tokens stay on the connect service. We
 * save it as the user's connect:google credential (one row per user,
 * refreshed on reconnect) and land back on the Credentials page.
 */
async function ConnectReturn({
  status,
  provider,
  connectionId,
}: {
  status: string | null;
  provider: string | null;
  connectionId: string | null;
}) {
  await connection();

  if (status !== "connected" || provider !== "google" || !connectionId) {
    return (
      <div className="mx-auto w-full max-w-[560px] p-4 sm:p-6">
        <div className="rounded-xl border p-5 text-center">
          <p className="font-medium">The Google connection did not complete</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            The connect service did not confirm a finished connection, so nothing was saved. You can start again from the Credentials page.
          </p>
          <Button asChild className="mt-4">
            <Link href="/personal/credentials">Back to Credentials</Link>
          </Button>
        </div>
      </div>
    );
  }

  const user = await requireUser();
  const data = encryptSecret(JSON.stringify({ viaConnect: true, connectionId }));
  const existing = await prisma.credential.findFirst({
    where: { userId: user.id, type: CONNECT_GOOGLE_CREDENTIAL_TYPE },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (existing) {
    await prisma.credential.update({ where: { id: existing.id }, data: { data, name: "Google account" } });
  } else {
    await prisma.credential.create({
      data: { userId: user.id, type: CONNECT_GOOGLE_CREDENTIAL_TYPE, name: "Google account", data },
    });
  }
  redirect("/personal/credentials?gconnected=1");
}

export default async function ConnectReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; provider?: string; connection?: string }>;
}) {
  const params = await searchParams;
  return (
    <Suspense fallback={<Skeleton className="m-6 h-40 rounded-xl" />}>
      <ConnectReturn
        status={params.status ?? null}
        provider={params.provider ?? null}
        connectionId={params.connection ?? null}
      />
    </Suspense>
  );
}
