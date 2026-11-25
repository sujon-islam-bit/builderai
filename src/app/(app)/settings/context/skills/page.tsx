import type { Metadata } from "next";
import { Card, CardContent } from "@/components/ui/card";
import { SettingsHeader, SoonPill } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "Skills", robots: { index: false, follow: false } };

export default function SkillsPage() {
  return (
    <div>
      <SettingsHeader title="Skills" plain="A skill is know-how you teach the assistant once — a checklist, a format, a way of writing.">
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          Create skills <SoonPill />
        </span>
      </SettingsHeader>
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-base font-medium">No skills yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            When skills open, you will add them by writing one or uploading a SKILL.md file, and the
            assistant will use them in every agent it builds.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
