import type { Metadata } from "next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SettingsHeader, ToggleRow } from "@/components/settings/settings-ui";
import { setChatEnabled } from "@/lib/actions/preferences";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Chat", robots: { index: false, follow: false } };

export default async function ChatSettingsPage() {
  const session = await requireUser();
  const me = await prisma.user.findUnique({ where: { id: session.id }, select: { chatEnabled: true } });
  return (
    <div>
      <SettingsHeader
        title="Chat"
        plain="Chat is the test conversation inside the agent editor and the Agents studio, where you talk to an agent before publishing it."
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Availability</CardTitle>
        </CardHeader>
        <CardContent>
          <ToggleRow
            label="Enable Chat"
            plain="When off, the test chat is hidden everywhere. Your agents still run from schedules, webhooks and forms as usual."
            initial={me?.chatEnabled ?? true}
            onToggle={setChatEnabled}
          />
        </CardContent>
      </Card>
    </div>
  );
}
