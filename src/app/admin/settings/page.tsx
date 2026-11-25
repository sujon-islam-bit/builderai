import { getAdminSettings } from "@/lib/admin/settings";
import { connection } from "next/server";
import { AdminHeader } from "@/components/admin/ui";
import { SettingsForm, type ApiKeyInfo } from "@/components/admin/settings-forms";

export default async function AdminSettingsPage() {
  await connection();
  const settings = await getAdminSettings();
  // API key values never reach the browser: the form gets the settings
  // without them, plus a masked per-provider summary.
  const { apiKeys, ...safeSettings } = settings;
  const keyInfo: Record<string, ApiKeyInfo> = {
    gemini: {
      panelHint: apiKeys.gemini ? `••••${apiKeys.gemini.slice(-4)}` : null,
      envSet: Boolean(process.env.GEMINI_API_KEY),
    },
    claude: {
      panelHint: apiKeys.claude ? `••••${apiKeys.claude.slice(-4)}` : null,
      envSet: Boolean(process.env.ANTHROPIC_API_KEY),
    },
    openai: {
      panelHint: apiKeys.openai ? `••••${apiKeys.openai.slice(-4)}` : null,
      envSet: Boolean(process.env.OPENAI_API_KEY),
    },
  };
  return (
    <div className="space-y-6">
      <AdminHeader eyebrow="Control" title="Settings" />
      <SettingsForm initial={safeSettings} keyInfo={keyInfo} />
    </div>
  );
}
