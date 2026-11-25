import type { Metadata } from "next";
import { Card, CardContent } from "@/components/ui/card";
import { SettingsHeader, SoonPill } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "Community nodes", robots: { index: false, follow: false } };

export default function CommunityNodesPage() {
  return (
    <div>
      <SettingsHeader
        title="Community nodes"
        plain="Extra blocks made by other builders that you can install into your editor."
      />
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
          <p className="text-base font-medium">No community nodes installed</p>
          <p className="max-w-md text-sm text-muted-foreground">
            BuilderAI does not have a community package system yet — every block in your editor today is
            built in and tested by us. When community nodes open, installed packages will be listed here.
          </p>
          <SoonPill />
        </CardContent>
      </Card>
    </div>
  );
}
