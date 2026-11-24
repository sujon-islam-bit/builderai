import { getAdminSettings } from "@/lib/admin/settings";
import { connection } from "next/server";
import { AdminHeader } from "@/components/admin/ui";
import { SettingsForm } from "@/components/admin/settings-forms";

export default async function AdminSettingsPage() {
  await connection();
  const settings = await getAdminSettings();
  const keyStatus: Record<string, boolean> = {
    gemini: Boolean(process.env.GEMINI_API_KEY),
    claude: Boolean(process.env.ANTHROPIC_API_KEY),
    openai: Boolean(process.env.OPENAI_API_KEY),
  };
  return (
    <div className="space-y-6">
      <AdminHeader eyebrow="Control" title="Settings" />
      <SettingsForm initial={settings} keyStatus={keyStatus} />
    </div>
  );
}
