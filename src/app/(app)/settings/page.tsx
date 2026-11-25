import { redirect } from "next/navigation";

/** Settings lands on Profile & preferences, like n8n lands on its first page. */
export default function SettingsPage() {
  redirect("/settings/personal");
}
