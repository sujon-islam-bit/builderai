import Link from "next/link";
import { cn } from "@/lib/utils";

// Pink node mark. Same geometry as src/app/icon.svg and favicon.ico.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7 shrink-0 text-brand", className)} aria-hidden>
      <circle cx="8" cy="11" r="4.2" fill="currentColor" />
      <circle cx="24" cy="11" r="4.2" fill="currentColor" />
      <circle cx="8" cy="23" r="4.2" fill="currentColor" />
      <rect x="8" y="9.2" width="16" height="3.6" rx="1.8" fill="currentColor" />
      <rect x="6.2" y="11" width="3.6" height="12" rx="1.8" fill="currentColor" />
    </svg>
  );
}

export function Logo({
  href = "/",
  className,
  compactOnMobile = false,
}: {
  href?: string;
  className?: string;
  /** Hide the wordmark on narrow screens (app header) */
  compactOnMobile?: boolean;
}) {
  return (
    <Link href={href} className={cn("flex items-center gap-1.5 text-foreground", className)}
      aria-label="BuilderAI">
      <LogoMark />
      <span className={cn("text-[15px] font-medium tracking-[-0.04em]", compactOnMobile && "hidden sm:inline")}>BuilderAI</span>
    </Link>
  );
}
