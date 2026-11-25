import type { Metadata } from "next";
import { GatedState, SettingsHeader } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "Single sign-on", robots: { index: false, follow: false } };

export default function SsoPage() {
  return (
    <div>
      <SettingsHeader title="Single sign-on (SSO)" plain="One company login for the whole team." />
      <GatedState
        title="SSO is part of a higher plan"
        plain="Connecting SAML or OIDC sign-in needs a higher plan. Until then, everyone signs in with an email code, which works the same for every account."
      />
    </div>
  );
}
