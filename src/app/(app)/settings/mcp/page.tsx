import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SettingsHeader, SoonPill } from "@/components/settings/settings-ui";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Instance-level MCP", robots: { index: false, follow: false } };

export default async function McpPage() {
  const session = await requireUser();
  const me = await prisma.user.findUnique({ where: { id: session.id }, select: { plan: true } });
  const isPro = me?.plan === "pro";
  return (
    <div>
      <SettingsHeader
        title="Instance-level MCP"
        plain="MCP lets tools like Claude or ChatGPT build and edit your agents for you, from their own chat."
      />
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
          {isPro ? (
            <>
              <p className="text-base font-medium">MCP access is part of your Pro plan</p>
              <p className="max-w-md text-sm text-muted-foreground">
                The connection screen is still being finished — when it opens, you will connect your MCP
                client here and building through it will cost no credits.
              </p>
              <SoonPill />
            </>
          ) : (
            <>
              <p className="text-base font-medium">MCP access is a Pro feature</p>
              <p className="max-w-md text-sm text-muted-foreground">
                On the Free plan you build inside BuilderAI. Upgrade to Pro and you can also build through
                Claude or ChatGPT over MCP — building that way costs no credits; running agents still uses
                credits as usual.
              </p>
              <Badge variant="outline" className="mt-2">
                Pro plan
              </Badge>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
