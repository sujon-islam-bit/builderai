import type { Metadata } from "next";
import { GatedState, SettingsHeader } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "Environments", robots: { index: false, follow: false } };

export default function EnvironmentsPage() {
  return (
    <div>
      <SettingsHeader
        title="Environments"
        plain="Separate places to test and run — for example, a testing copy of a workflow before the real one."
      />
      <GatedState
        title="Environments are part of a higher plan"
        plain="Running separate test and live environments needs a higher plan. Today everything runs in your one workspace."
      />
    </div>
  );
}
