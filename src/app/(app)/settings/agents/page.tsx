import type { Metadata } from "next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SettingsHeader, ToggleRow } from "@/components/settings/settings-ui";
import { setAgentsEnabled } from "@/lib/actions/preferences";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Agents", robots: { index: false, follow: false } };

export default async function AgentsSettingsPage() {
  const session = await requireUser();
  const me = await prisma.user.findUnique({ where: { id: session.id }, select: { agentsEnabled: true } });
  return (
    <div>
      <SettingsHeader
        title="Agents"
        plain="Standalone agents are the chat-first agents you build in the Agents studio — separate from canvas workflows."
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Availability</CardTitle>
        </CardHeader>
        <CardContent>
          <ToggleRow
            label="Enable Agents"
            plain="When off, new standalone agents cannot be created or run. Your existing agents and all canvas workflows stay untouched."
            initial={me?.agentsEnabled ?? true}
            onToggle={setAgentsEnabled}
          />
        </CardContent>
      </Card>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">Code sandbox</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            When an agent runs a Code block, it runs in a small sealed sandbox with a one-second limit —
            it cannot reach your files, your network, or anything outside its own step.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
