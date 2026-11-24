import { getAdminSettings } from "@/lib/admin/settings";
import { connection } from "next/server";
import { AdminHeader } from "@/components/admin/ui";
import { ToolsForm } from "@/components/admin/settings-forms";

export default async function AdminToolsPage() {
  await connection();
  const settings = await getAdminSettings();
  return (
    <div className="space-y-6">
      <AdminHeader eyebrow="Control" title="Tools & limits" />
      <ToolsForm initial={settings} />
    </div>
  );
}
