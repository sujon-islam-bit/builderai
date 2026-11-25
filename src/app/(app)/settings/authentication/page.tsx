import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { SettingsHeader } from "@/components/settings/settings-ui";

export const metadata: Metadata = { title: "Authentication", robots: { index: false, follow: false } };

const ROWS = [
  {
    href: "/settings/authentication/sso",
    label: "Single sign-on (SSO)",
    plain: "Let a team sign in with their company account (SAML or OIDC) instead of an email code.",
  },
  {
    href: "/settings/authentication/ldap",
    label: "LDAP",
    plain: "Connect a company directory server so its users can sign in here.",
  },
];

export default function AuthenticationPage() {
  return (
    <div>
      <SettingsHeader
        title="Authentication"
        plain="How people sign in. Today everyone signs in with a one-time code sent to their email."
      />
      <Card>
        <CardContent className="divide-y p-0">
          {ROWS.map((row) => (
            <Link key={row.href} href={row.href} className="block px-4 py-4 hover:bg-accent/50">
              <p className="text-sm font-medium">{row.label}</p>
              <p className="text-sm text-muted-foreground">{row.plain}</p>
            </Link>
          ))}
          <div className="px-4 py-4">
            <p className="text-sm font-medium">Two-factor authentication</p>
            <p className="text-sm text-muted-foreground">
              Optional for now. Requiring it for everyone is a policy — see Settings → Policies.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
