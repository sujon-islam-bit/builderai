"use client";

import { MenuIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UserMenu, type MenuUser } from "@/components/user-menu";
import { NAV } from "@/lib/marketing";
import { cn } from "@/lib/utils";

const linkClass =
  "rounded-full px-2.5 py-1.5 text-[13px] tracking-[0.12em] uppercase hover:bg-black/5 dark:hover:bg-white/10";

export function SiteHeader({
  user,
  plan = "free",
  pending = false,
}: {
  user: MenuUser | null;
  plan?: "free" | "pro";
  pending?: boolean;
}) {
  const pathname = usePathname();
  // The mobile menu remembers the page it was opened on, so it closes itself on navigation.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const close = () => setOpenOn(null);
  const signedIn = Boolean(user);
  const mobileItems = signedIn ? NAV : [...NAV, { href: "/sign-in", label: "Sign in" }];

  // Escape closes the mobile menu, like any dropdown.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenOn(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-4">
      <div className="mx-auto flex h-14 max-w-[1180px] items-center gap-1 rounded-full bg-white px-2 shadow-[0_1px_2px_rgba(22,22,22,0.06)] ring-1 ring-black/5 sm:px-3 dark:bg-[#1a1a1a] dark:ring-white/10">
        <Logo className="px-2" />
        <nav className="ml-2 hidden items-center lg:flex">
          {NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Link key={item.href} href={item.href} className={cn(linkClass, active && "bg-black/5 dark:bg-white/10")}>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          {pending ? (
            <Skeleton className="size-8 rounded-full" />
          ) : signedIn && user ? (
            <UserMenu user={user} plan={plan} />
          ) : (
            <>
              <Button variant="ghost" className="hidden h-9 rounded-full px-3 text-[13px] tracking-[0.12em] uppercase sm:inline-flex" asChild>
                <Link href="/sign-in">Sign in</Link>
              </Button>
              <Button className="h-9 rounded-full bg-[#ffbcca] px-4 text-[13px] tracking-[0.12em] text-[#212121] uppercase hover:bg-[#ffadc4]" asChild>
                <Link href="/sign-up">
                  <span className="sm:hidden">Start</span>
                  <span className="hidden sm:inline">Get started</span>
                </Link>
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpenOn(open ? null : pathname)}
          >
            {/* The two icons cross-fade and rotate into each other. */}
            <span className="relative size-4">
              <MenuIcon
                className={cn(
                  "absolute inset-0 size-4 transition-all duration-300 ease-out motion-reduce:transition-none",
                  open ? "rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100",
                )}
              />
              <XIcon
                className={cn(
                  "absolute inset-0 size-4 transition-all duration-300 ease-out motion-reduce:transition-none",
                  open ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0",
                )}
              />
            </span>
          </Button>
        </div>
      </div>
      {/* Tapping outside the menu closes it. */}
      <div
        aria-hidden
        onClick={close}
        className={cn(
          "fixed inset-0 -z-10 bg-black/10 transition-opacity duration-300 lg:hidden dark:bg-black/40",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      {/*
        The menu stays mounted so it can animate out as well as in. While closed it is
        "invisible" and "inert", so its links can't be focused or clicked.
      */}
      <nav
        id="mobile-menu"
        aria-label="Main"
        inert={!open}
        className={cn(
          "absolute inset-x-3 top-full mx-auto mt-2 max-w-[1180px] origin-top rounded-3xl bg-white px-3 py-3 shadow-lg ring-1 ring-black/5 transition-all duration-300 ease-out motion-reduce:transition-none sm:inset-x-4 lg:hidden dark:bg-[#1a1a1a] dark:ring-white/10",
          open ? "visible translate-y-0 scale-100 opacity-100" : "invisible -translate-y-2 scale-[0.98] opacity-0",
        )}
      >
        {mobileItems.map((item, index) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={close}
            aria-current={pathname === item.href ? "page" : undefined}
            // Items drift in one after another when the menu opens; they all leave together.
            style={{ transitionDelay: open ? `${80 + index * 35}ms` : "0ms" }}
            className={cn(
              "block rounded-full px-3 py-2 text-sm tracking-[0.12em] uppercase transition-all duration-300 ease-out hover:bg-muted motion-reduce:transition-none",
              pathname === item.href && "bg-muted",
              item.href === "/sign-in" && "sm:hidden",
              open ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
