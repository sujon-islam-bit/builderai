"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ActivityIcon,
  ArrowLeftIcon,
  BotIcon,
  CreditCardIcon,
  LayoutDashboardIcon,
  SettingsIcon,
  ShieldAlertIcon,
  SlidersHorizontalIcon,
  UsersIcon,
  WalletIcon,
  ScrollTextIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/logo";

const GROUPS: {
  label: string;
  items: { href: string; label: string; icon: typeof UsersIcon }[];
}[] = [
  {
    label: "Manage",
    items: [
      { href: "/admin", label: "Overview", icon: LayoutDashboardIcon },
      { href: "/admin/users", label: "Users", icon: UsersIcon },
      { href: "/admin/agents", label: "Agents & templates", icon: BotIcon },
      { href: "/admin/runs", label: "Runs & activity", icon: ActivityIcon },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/admin/billing", label: "Billing", icon: WalletIcon },
      { href: "/admin/plans", label: "Plans & credits", icon: CreditCardIcon },
    ],
  },
  {
    label: "Control",
    items: [
      { href: "/admin/tools", label: "Tools & limits", icon: SlidersHorizontalIcon },
      { href: "/admin/moderation", label: "Moderation", icon: ShieldAlertIcon },
      { href: "/admin/team", label: "Team & audit log", icon: ScrollTextIcon },
      { href: "/admin/settings", label: "Settings", icon: SettingsIcon },
    ],
  },
];

export function AdminSidebar() {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r bg-card/60 px-4 py-6 md:flex">
      <Link href="/admin" className="flex items-center gap-2.5 px-2">
        <Logo />
        <span className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          Owner
        </span>
      </Link>

      <nav className="mt-8 flex-1 space-y-7 overflow-y-auto">
        {GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
              {group.label}
            </p>
            <ul className="mt-2 space-y-1">
              {group.items.map((item) => {
                const active =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(
                        "flex items-center gap-3 rounded-full px-3 py-2 text-sm font-medium transition-colors",
                        active
                          ? "bg-brand text-brand-foreground"
                          : "text-foreground/80 hover:bg-muted",
                      )}
                    >
                      <Icon className="size-4" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <Link
        href="/dashboard"
        className="mt-6 inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-muted"
      >
        <ArrowLeftIcon className="size-4" />
        Back to app
      </Link>
    </aside>
  );
}

export function AdminMobileNav() {
  const pathname = usePathname();
  const items = GROUPS.flatMap((g) => g.items);
  return (
    <div className="flex gap-1.5 overflow-x-auto px-4 pb-2 md:hidden">
      {items.map((item) => {
        const active =
          item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium whitespace-nowrap",
              active ? "bg-brand text-brand-foreground" : "border text-foreground/80",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
