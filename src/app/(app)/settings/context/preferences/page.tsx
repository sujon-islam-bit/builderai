import type { Metadata } from "next";
import { Card, CardContent } from "@/components/ui/card";
import { SettingsHeader, SoonPill } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "Preferences", robots: { index: false, follow: false } };

const EXAMPLES = [
  { title: "Workflows", text: "Name every workflow by what it does, in plain words." },
  { title: "Agents", text: "Keep agent instructions short and in simple English." },
  { title: "Credentials", text: "Ask before connecting any new account." },
  { title: "Answers", text: "Explain each step in one short line while you work." },
];

export default function PreferencesPage() {
  return (
    <div>
      <SettingsHeader
        title="Preferences"
        plain="Standing instructions the assistant follows in every build chat. You have none yet — here is the shape they take."
      >
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          Write your own <SoonPill />
        </span>
      </SettingsHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        {EXAMPLES.map((ex) => (
          <Card key={ex.title}>
            <CardContent className="space-y-2 py-4">
              <p className="text-sm font-medium">{ex.title} — example</p>
              <p className="text-sm text-muted-foreground">“{ex.text}”</p>
              <SoonPill />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
