import Link from "next/link";
import { cn } from "@/lib/utils";

const RAISED =
  "inline-flex h-11 items-center rounded-full bg-brand px-5 text-sm font-medium text-brand-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_6px_0_rgba(0,0,0,0.18)] transition-transform hover:-translate-y-px active:translate-y-0.5 active:shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_0_rgba(0,0,0,0.18)]";

export function FeatureCard({
  icon,
  eyebrow,
  title,
  body,
  chips,
  action,
  more,
  href,
  id,
  index = 0,
  mark = "check",
  as = "h2",
  className,
}: {
  icon?: React.ReactNode;
  eyebrow?: string;
  title: string;
  body: string;
  chips?: readonly string[];
  action?: { href: string; label: string };
  more?: { href: string; label: string };
  /** Whole card is one link. Skips the inner buttons. */
  href?: string;
  id?: string;
  index?: number;
  mark?: "check" | "dash";
  as?: "h2" | "h3";
  className?: string;
}) {
  const Heading = as;
  const shell = cn(
    "feature-card group relative flex h-full flex-col overflow-hidden rounded-[28px] border bg-card p-6 text-card-foreground shadow-sm",
    href && "outline-none focus-visible:ring-2 focus-visible:ring-ring",
    className,
  );
  const style = { animationDelay: `${Math.min(index, 8) * 70}ms` };
  const inner = (
    <>
      <div className="pointer-events-none absolute -top-16 -right-10 size-48 rotate-12 rounded-[40px] bg-brand/15 blur-2xl" />
      <div className="relative flex h-full flex-1 flex-col">
        {icon ? (
          <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-brand/10 text-brand [&_svg]:size-5">{icon}</span>
        ) : null}
        {eyebrow ? <p className={cn("text-sm font-medium text-brand", icon && "mt-6")}>{eyebrow}</p> : null}
        <Heading className={cn("text-xl font-semibold tracking-tight", icon && !eyebrow ? "mt-6" : eyebrow ? "mt-2" : undefined)}>
          {title}
        </Heading>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
        {chips && chips.length > 0 ? (
          <ul className="mt-5 grid gap-2 text-sm">
            {chips.map((chip) => (
              <li key={chip} className="flex items-start gap-2">
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[10px]",
                    mark === "dash" ? "bg-muted text-muted-foreground" : "bg-brand/10 text-brand",
                  )}
                >
                  {mark === "dash" ? "—" : "✓"}
                </span>
                <span className={mark === "dash" ? "text-muted-foreground" : undefined}>{chip}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {href ? (
          <span className="mt-auto pt-6 text-sm font-medium underline decoration-transparent underline-offset-4 group-hover:decoration-current">Open</span>
        ) : action || more ? (
          <div className="mt-auto flex items-center gap-4 pt-6">
            {action ? (
              <Link href={action.href} className={RAISED}>
                {action.label}
              </Link>
            ) : null}
            {more ? (
              <Link href={more.href} className="text-sm font-medium underline decoration-transparent underline-offset-4 hover:decoration-current">
                {more.label}
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  );

  if (href) {
    return (
      <Link href={href} id={id} className={shell} style={style}>
        {inner}
      </Link>
    );
  }

  return (
    <article id={id} className={shell} style={style}>
      {inner}
    </article>
  );
}
