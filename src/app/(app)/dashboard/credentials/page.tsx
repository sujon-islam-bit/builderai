import type { Metadata } from "next";
import { Suspense } from "react";
import { CredentialsScreen } from "@/components/credentials/credentials-screen";
import { OverviewHeader } from "@/components/home/overview-header";
import { Skeleton } from "@/components/ui/skeleton";
import { googleConnectReady, listCredentials } from "@/lib/actions/credentials";
import { appBaseUrl, buildConnectUrl, CONNECT_GOOGLE_CREDENTIAL_TYPE, isConnectConfigured } from "@/lib/connect/client";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Credentials" };

async function CredentialsData({ flag, openCreate }: { flag: string | null; openCreate: boolean }) {
  const user = await requireUser();
  const [credentials, ready] = await Promise.all([listCredentials(), googleConnectReady()]);
  const connectConfigured = isConnectConfigured();
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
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
        embedded
        createWorkflowHref="/dashboard"
      />
    </div>
  );
}

export default async function OverviewCredentialsPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string; create?: string }>;
}) {
  const params = await searchParams;
  const flag = params.connected ? "connected" : params.error ? "error" : null;
  return (
    <>
      <Suspense fallback={<Skeleton className="m-6 h-40 rounded-xl" />}>
        <OverviewHeader active="credentials" />
      </Suspense>
      <Suspense fallback={<Skeleton className="m-6 h-80 rounded-xl" />}>
        <CredentialsData flag={flag} openCreate={params.create === "1"} />
      </Suspense>
    </>
  );
}
