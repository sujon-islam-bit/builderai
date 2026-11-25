import type { Metadata } from "next";
import { Suspense } from "react";
import { CredentialsScreen } from "@/components/credentials/credentials-screen";
import { Skeleton } from "@/components/ui/skeleton";
import { googleConnectReady, listCredentials } from "@/lib/actions/credentials";
import { appBaseUrl, buildConnectUrl, CONNECT_GOOGLE_CREDENTIAL_TYPE, isConnectConfigured } from "@/lib/connect/client";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Credentials" };

async function CredentialsData({ flag, openCreate }: { flag: string | null; openCreate: boolean }) {
  const user = await requireUser();
  const [credentials, ready] = await Promise.all([listCredentials(null), googleConnectReady()]);
  const connectConfigured = isConnectConfigured();
  return (
    <CredentialsScreen
      credentials={credentials}
      googleReady={ready}
      userName={user.name}
      userEmail={user.email}
      flag={flag}
      openCreate={openCreate}
      connectConfigured={connectConfigured}
      connectUrl={
        connectConfigured
          ? buildConnectUrl("google", user.id, `${appBaseUrl()}/personal/credentials/connect-return`)
          : null
      }
      googleConnected={credentials.some((c) => c.type === CONNECT_GOOGLE_CREDENTIAL_TYPE)}
    />
  );
}

export default async function CredentialsPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; gconnected?: string; error?: string; create?: string }>;
}) {
  const params = await searchParams;
  const flag = params.connected ? "connected" : params.gconnected ? "gconnected" : params.error ? "error" : null;
  return (
    <Suspense fallback={<Skeleton className="m-6 h-80 rounded-xl" />}>
      <CredentialsData flag={flag} openCreate={params.create === "1"} />
    </Suspense>
  );
}
