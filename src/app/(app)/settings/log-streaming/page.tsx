import type { Metadata } from "next";
import { GatedState, SettingsHeader } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "Log streaming", robots: { index: false, follow: false } };

export default function LogStreamingPage() {
  return (
    <div>
      <SettingsHeader
        title="Log streaming"
        plain="Send every run's log to an outside monitoring tool, so a team can watch all its automations in one place."
      />
      <GatedState
        title="Log streaming is part of a higher plan"
        plain="Streaming logs to an outside tool needs a higher plan. Your full run history is always available here under Executions."
      />
    </div>
  );
}
