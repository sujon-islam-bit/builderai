import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarMenuButton } from "@/components/sidebar-menu-button";
import { BillingHydrate } from "@/components/billing-hydrate";
import { CreditsMenu } from "@/components/credits-menu";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { TimeZoneCookie } from "@/components/time-zone-cookie";
import { Skeleton } from "@/components/ui/skeleton";
import { UserMenu } from "@/components/user-menu";
import { assistantCredits } from "@/lib/billing";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requireUser } from "@/lib/session";
import { getAdminSettingsCached } from "@/lib/admin/settings";

/** Reads the session, so it streams in behind a Suspense boundary (Cache Components). */
async function CurrentUserMenu() {
  const user = await requireUser();
  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { plan: true } });
  return <UserMenu user={user} plan={row?.plan === "pro" ? "pro" : "free"} />;
}

async function CreditBalance() {
  const user = await requireUser();
  const credits = await assistantCredits(user.id);
  return (
    <>
      <BillingHydrate userId={user.id} plan={credits.plan} />
      <CreditsMenu plan={credits.plan} remaining={credits.remaining} total={credits.total} bonus={credits.bonus} />
    </>
  );
}

/** Owner's announcement banner (admin panel → Settings). */
async function AnnouncementBar() {
  try {
    const settings = await getAdminSettingsCached();
    if (!settings.announcement.trim()) return null;
    return (
      <div className="bg-brand px-4 py-2 text-center text-sm font-medium text-brand-foreground">
        {settings.announcement}
      </div>
    );
  } catch {
    return null;
  }
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <TimeZoneCookie />
      <Suspense fallback={null}>
        <AnnouncementBar />
      </Suspense>
      <header className="sticky top-0 z-20 flex h-14 w-full items-center gap-3 border-b bg-background/80 px-4 backdrop-blur dark:bg-background dark:backdrop-blur-none">
        <SidebarMenuButton />
        <Logo href="/assistant" compactOnMobile />
        <div className="ml-auto flex items-center gap-1.5">
          <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
            <CreditBalance />
          </Suspense>
          <ThemeToggle />
          <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
            <CurrentUserMenu />
          </Suspense>
        </div>
      </header>
      <div className="flex min-h-0 w-full flex-1">
        <Suspense fallback={<SidebarFallback />}>
          <AppSidebar />
        </Suspense>
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}

function GateNotice({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

/** Session check streams here so the header and sidebar stay on screen.
 *  Also enforces the admin panel's suspension and maintenance gates. */
async function SignedIn({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?reauth=1");
  const row = await prisma.user
    .findUnique({ where: { id: user.id }, select: { role: true, suspended: true } })
    .catch(() => null);
  if (row?.suspended) {
    return (
      <GateNotice
        title="Account suspended"
        body="This account has been suspended by the workspace owner. If you think this is a mistake, contact the owner."
      />
    );
  }
  const isStaff = row?.role === "owner" || row?.role === "support";
  if (!isStaff) {
    const maintenance = await getAdminSettingsCached()
      .then((s) => s.maintenanceMode)
      .catch(() => false);
    if (maintenance) {
      return (
        <GateNotice
          title="We'll be right back"
          body="BuilderAI is paused for maintenance. Your agents and credits are safe — try again soon."
        />
      );
    }
  }
  return children;
}

function SidebarFallback() {
  return (
    <div className="sticky top-14 hidden h-[calc(100svh-3.5rem)] w-60 shrink-0 border-r border-sidebar-border bg-sidebar lg:block" aria-hidden>
      <div className="grid gap-2 p-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full rounded-md" />
        ))}
      </div>
    </div>
  );
}

function MainSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-2 h-4 w-56" />
      <Skeleton className="mt-6 h-16 w-full rounded-2xl" />
      <div className="mt-6 grid gap-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Shell>
      <Suspense fallback={<MainSkeleton />}>
        <SignedIn>{children}</SignedIn>
      </Suspense>
    </Shell>
  );
}
