import Link from "next/link";
import { Button } from "@/components/ui/button";

export function PageIntro({
  eyebrow,
  title,
  body,
  children,
}: {
  eyebrow?: string;
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="px-4 pt-16 pb-8 text-center sm:pt-24">
      {eyebrow && <p className="text-sm font-medium text-brand">{eyebrow}</p>}
      <h1 className="mx-auto mt-3 max-w-4xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">{title}</h1>
      <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">{body}</p>
      {children && <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>}
    </section>
  );
}

export function CtaBand({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <section className="px-4 py-20">
      <div className="mx-auto max-w-3xl px-4 py-8 text-center">
        <h2 className="text-4xl font-medium tracking-tight text-balance sm:text-6xl">{title}</h2>
        <p className="mx-auto mt-4 max-w-xl text-pretty text-muted-foreground">{body}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button className="h-11 rounded-full bg-[#ffbcca] px-5 text-[13px] tracking-[0.12em] text-[#212121] uppercase hover:bg-[#ffadc4]" asChild>
            <Link href="/sign-up">Start building</Link>
          </Button>
          <Button variant="secondary" className="h-11 rounded-full px-5 text-[13px] tracking-[0.12em] uppercase" asChild>
            <Link href="/contact">Talk to us</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
