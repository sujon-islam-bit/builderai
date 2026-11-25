import type { Metadata } from "next";
import { GatedState, SettingsHeader } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "External secrets", robots: { index: false, follow: false } };

export default function ExternalSecretsPage() {
  return (
    <div>
      <SettingsHeader
        title="External secrets"
        plain="Keep API keys in an outside vault (like AWS or HashiCorp) and let workflows read them from there."
      />
      <GatedState
        title="External secrets are part of a higher plan"
        plain="Connecting an outside secrets vault needs a higher plan. Today, keys you add here — your own AI key and app connections — are encrypted on our side and never shown again after saving."
      />
    </div>
  );
}
