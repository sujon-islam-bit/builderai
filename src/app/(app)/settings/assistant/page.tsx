import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SettingsHeader, SoonPill } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "Assistant", robots: { index: false, follow: false } };

const SOON_ROWS = [
  { label: "Browser use", plain: "Let the assistant open web pages while it works." },
  { label: "MCP servers for the assistant", plain: "Let users connect their own MCP servers to the assistant." },
  { label: "Permission levels per action", plain: "Choose, action by action, what the assistant may do on its own and what it must ask first." },
  { label: "Data sent to the model", plain: "Control whether field names and real data values are included when the assistant works." },
];

export default function AssistantSettingsPage() {
  return (
    <div>
      <SettingsHeader
        title="Assistant"
        plain="The assistant is the chat that builds agents for you. Its main control lives inside the chat itself."
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Approval mode</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Before the assistant changes an agent, it can ask you first or apply changes right away. You
            choose this inside the build chat, next to the message box — the choice is remembered on this
            device.
          </p>
          <Button asChild size="sm">
            <Link href="/build">Open the build chat</Link>
          </Button>
        </CardContent>
      </Card>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">More controls</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          {SOON_ROWS.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="text-sm font-medium">{row.label}</p>
                <p className="text-sm text-muted-foreground">{row.plain}</p>
              </div>
              <SoonPill />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
