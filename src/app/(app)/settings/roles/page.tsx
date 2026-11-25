import type { Metadata } from "next";
import { GatedState, SettingsHeader } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "Roles", robots: { index: false, follow: false } };

export default function RolesPage() {
  return (
    <div>
      <SettingsHeader
        title="Roles"
        plain="Roles decide who can see and change what. Every account here starts with the standard roles: owner, support and user."
      />
      <GatedState
        title="Custom roles are part of a higher plan"
        plain="Making your own roles — for example, a teammate who can run agents but not change billing — needs a higher plan. The standard roles above keep working either way."
      />
    </div>
  );
}
