import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { SettingsHeader } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "Context", robots: { index: false, follow: false } };

const ROWS = [
  {
    href: "/settings/context/preferences",
    label: "Preferences",
    plain: "Standing instructions the assistant remembers — how you like agents named, written and built.",
    count: "0 preferences",
  },
  {
    href: "/settings/context/skills",
    label: "Skills",
    plain: "Reusable know-how you can teach the assistant once and use in every agent.",
    count: "0 skills",
  },
];

export default function ContextPage() {
  return (
    <div>
      <SettingsHeader
        title="Context"
        plain="What the assistant remembers about how you work, so you do not have to repeat it in every chat."
      />
      <Card>
        <CardContent className="divide-y p-0">
          {ROWS.map((row) => (
            <Link key={row.href} href={row.href} className="block px-4 py-4 hover:bg-accent/50">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium">{row.label}</p>
                <p className="text-xs text-muted-foreground">{row.count}</p>
              </div>
              <p className="text-sm text-muted-foreground">{row.plain}</p>
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
