import type { Metadata } from "next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GatedToggleRow, SettingsHeader } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "Policies", robots: { index: false, follow: false } };

export default function PoliciesPage() {
  return (
    <div>
      <SettingsHeader
        title="Policies"
        plain="Rules that apply to everyone on this workspace. On your current plan these are fixed — a higher plan lets you change them."
      />
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sign-in safety</CardTitle>
          </CardHeader>
          <CardContent>
            <GatedToggleRow
              label="Enforce 2FA"
              plain="Make every user set up two-factor authentication before they can sign in."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Data redaction</CardTitle>
          </CardHeader>
          <CardContent>
            <GatedToggleRow
              label="Redact executions"
              plain="Hide real data values in saved run history, so shared screenshots never leak customer data."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Personal space</CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            <GatedToggleRow
              label="Sharing workflows and credentials"
              plain="Allow people to share their personal workflows and credentials with others."
            />
            <GatedToggleRow
              label="Publishing workflows"
              plain="Allow people to publish workflows so anyone with the link can use them."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Public API limits</CardTitle>
          </CardHeader>
          <CardContent>
            <GatedToggleRow
              label="API key rate limits"
              plain="Cap how many calls one API key can make per minute."
              tag="Soon"
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
