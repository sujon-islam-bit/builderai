import type { Metadata } from "next";
import { GatedState, SettingsHeader } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "LDAP", robots: { index: false, follow: false } };

export default function LdapPage() {
  return (
    <div>
      <SettingsHeader title="LDAP" plain="Sign in with a company directory server." />
      <GatedState
        title="LDAP is part of a higher plan"
        plain="Connecting a directory server needs a higher plan. Until then, everyone signs in with an email code."
      />
    </div>
  );
}
