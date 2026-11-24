import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function AdminHeader({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          {eyebrow}
        </p>
        <h1 className="mt-1 text-[28px] leading-tight font-semibold sm:text-[34px]">{title}</h1>
      </div>
      {action}
    </div>
  );
}

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-[28px] border bg-card p-5 sm:p-6", className)}>{children}</div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-lg font-semibold">{children}</h2>;
}

export function Label({ children }: { children: ReactNode }) {
  return (
    <p className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
      {children}
    </p>
  );
}

/** Pink filled pill (Pro / Success / Active) or outline pill (Free / Failed). */
export function Pill({
  tone,
  children,
}: {
  tone: "pink" | "outline";
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        tone === "pink"
          ? "bg-brand/15 text-brand"
          : "border text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

export const primaryBtn =
  "inline-flex items-center justify-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-50";
export const outlineBtn =
  "inline-flex items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-50";
export const fieldCls =
  "w-full rounded-2xl border bg-background px-4 py-2.5 text-sm outline-none placeholder:text-muted-foreground focus:border-brand";
export const thCls =
  "px-4 py-3 text-left text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase";
export const tdCls = "px-4 py-3 text-sm";

export function fmtDate(d: Date): string {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function fmtDateTime(d: Date): string {
  return (
    d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) +
    ", " +
    d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" })
  );
}
