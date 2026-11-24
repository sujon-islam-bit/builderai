import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";
import { requireAdmin } from "@/lib/admin/guard";
import { AdminMobileNav, AdminSidebar } from "@/components/admin/admin-sidebar";
import { Logo } from "@/components/logo";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "Admin" };

/** The owner check streams in behind a Suspense boundary (Cache Components),
 *  the same pattern as the app shell's SignedIn wrapper. */
async function Guarded({ children }: { children: ReactNode }) {
  await requireAdmin();
  return children;
}

function AdminSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-2 h-9 w-56" />
      <Skeleton className="mt-6 h-40 w-full rounded-[28px]" />
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-[28px]" />
        ))}
      </div>
      <Skeleton className="mt-4 h-64 w-full rounded-[28px]" />
    </div>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-background">
      <AdminSidebar />
      <div className="min-w-0 flex-1">
        <div className="md:hidden">
          <div className="flex items-center justify-between px-4 pt-4 pb-3">
            <span className="flex items-center gap-2">
              <Logo />
              <span className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
                Owner
              </span>
            </span>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium"
            >
              <ArrowLeftIcon className="size-3.5" />
              Back to app
            </Link>
          </div>
          <AdminMobileNav />
        </div>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:py-10">
          <Suspense fallback={<AdminSkeleton />}>
            <Guarded>{children}</Guarded>
          </Suspense>
        </main>
      </div>
    </div>
  );
}
