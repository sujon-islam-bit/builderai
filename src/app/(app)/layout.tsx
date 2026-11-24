import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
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

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <TimeZoneCookie />
      <header className="sticky top-0 z-20 flex h-14 w-full items-center gap-3 border-b bg-background/80 px-4 backdrop-blur dark:bg-background dark:backdrop-blur-none">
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

/** Session check streams here so the header and sidebar stay on screen. */
async function SignedIn({ children }: { children: React.ReactNode }) {
  if (!(await getCurrentUser())) redirect("/sign-in?reauth=1");
  return children;
}

function SidebarFallback() {
  return (
    <div className="sticky top-14 h-[calc(100svh-3.5rem)] w-16 shrink-0 border-r border-sidebar-border bg-sidebar lg:w-60" aria-hidden>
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
