import Link from "next/link";
import { Logo } from "@/components/logo";
import { FOOTER } from "@/lib/marketing";

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">
            A visual canvas for AI agents. Open any node and see what it does.
          </p>
        </div>
        {FOOTER.map((column) => (
          <div key={column.title}>
            <div className="text-[13px] tracking-[0.12em] uppercase">{column.title}</div>
            <ul className="mt-3 grid gap-2">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-muted-foreground hover:text-foreground">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t py-4 text-center text-xs text-muted-foreground">BuilderAI</div>
    </footer>
  );
}
