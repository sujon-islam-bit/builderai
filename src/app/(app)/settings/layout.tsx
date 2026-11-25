import Link from "next/link";
import { Suspense } from "react";
import { SettingsNav } from "@/components/settings/settings-nav";
import { Skeleton } from "@/components/ui/skeleton";
import { assistantCredits } from "@/lib/billing";
import { requireUser } from "@/lib/session";

async function SettingsShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const credits = await assistantCredits(user.id);
  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="shrink-0 border-b lg:w-64 lg:border-r lg:border-b-0">
        <div className="px-3 pt-3 lg:px-3 lg:pt-4">
          <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-foreground">
            ← Settings
          </Link>
        </div>
        <SettingsNav creditsLeft={credits.remaining} />
      </div>
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Skeleton className="m-6 h-96 rounded-xl" />}>
      <SettingsShell>{children}</SettingsShell>
    </Suspense>
  );
}
