"use client";

import { ArrowLeftIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const PANELS = {
  "/sign-in": {
    src: "/marketing/workspace.jpg",
    quotes: [
      {
        quote: "I can point at the step that answered. The tool call is on the same screen as the chat.",
        name: "Research template",
        meta: "Example build",
      },
      {
        quote: "A router sends math one way and research the other. The graph is what actually runs.",
        name: "Question router",
        meta: "Example build",
      },
      {
        quote: "Paste a pull request URL. The review comes back with the diff the agent fetched.",
        name: "PR reviewer",
        meta: "Example build",
      },
    ],
  },
  "/sign-up": {
    src: "/marketing/engineering.jpg",
    quotes: [
      {
        quote: "I started from a template, changed the prompt, and the first run used that same graph.",
        name: "First agent",
        meta: "Example build",
      },
      {
        quote: "Weather and the local time sit on one agent. Ask about a city and both come back.",
        name: "Weather bot",
        meta: "Example build",
      },
      {
        quote: "The HTTP tool is one node. Point it at an API and the model fills the placeholders.",
        name: "Custom API",
        meta: "Example build",
      },
    ],
  },
} as const;

export function AuthShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Sign-up and the onboarding step after it (/welcome) share the "register" layout.
  const register = pathname.startsWith("/sign-up") || pathname.startsWith("/welcome");
  const panel = register ? PANELS["/sign-up"] : PANELS["/sign-in"];
  // The quote index belongs to one page; moving between sign-in and sign-up starts at the first quote.
  const [quoteState, setQuoteState] = useState({ path: pathname, index: 0 });
  const quoteIndex = quoteState.path === pathname ? quoteState.index : 0;
  const quote = panel.quotes[quoteIndex % panel.quotes.length];

  function step(direction: 1 | -1) {
    setQuoteState({ path: pathname, index: (quoteIndex + direction + panel.quotes.length) % panel.quotes.length });
  }

  return (
    <div className="flex min-h-screen bg-[#ececec] p-3 sm:p-5 dark:bg-[#0c0c0c]">
      <div className="relative grid min-h-[calc(100vh-1.5rem)] w-full overflow-hidden rounded-[28px] bg-background shadow-xl sm:min-h-[calc(100vh-2.5rem)] lg:grid-cols-2">
        <div className="pointer-events-none absolute top-5 left-5 z-10 hidden items-center gap-1.5 lg:flex">
          <span className="size-2.5 rounded-full bg-[#ff5f57]" />
          <span className="size-2.5 rounded-full bg-[#febc2e]" />
          <span className="size-2.5 rounded-full bg-[#28c840]" />
        </div>

        <div className={cn("flex flex-col px-6 py-6 sm:px-12", register ? "lg:order-2" : "lg:order-1")}>
          <div className="flex items-center justify-between">
            <Logo className="lg:invisible" />
            <ThemeToggle />
          </div>
          <div
            key={pathname}
            className="flex flex-1 animate-in items-center justify-center py-8 duration-500 fade-in slide-in-from-bottom-2"
          >
            <div className="w-full max-w-[360px]">
              <div className="mb-6 hidden justify-center lg:flex">
                <Logo />
              </div>
              {children}
            </div>
          </div>
        </div>

        <aside className={cn("relative hidden p-4 lg:block", register ? "lg:order-1" : "lg:order-2")}>
          <div className="relative h-full">
            <Link
              href="/"
              aria-label="Back to home"
              className={cn(
                "absolute top-9 z-20 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#f2f2f2] text-foreground shadow-sm transition-transform hover:scale-105 dark:bg-[#2a2a2a]",
                register ? "right-0 translate-x-1/2" : "left-0 -translate-x-1/2",
              )}
            >
              <ArrowLeftIcon className="size-4" />
            </Link>
            <div
              key={panel.src}
              className={cn(
                "relative h-full overflow-hidden rounded-[28px] bg-muted animate-in duration-700 fade-in",
                register ? "slide-in-from-left-6" : "slide-in-from-right-6",
              )}
              style={{
                maskImage: register
                  ? "radial-gradient(circle at calc(100% + 1px) 36px, transparent 34px, #000 35px)"
                  : "radial-gradient(circle at -1px 36px, transparent 34px, #000 35px)",
                WebkitMaskImage: register
                  ? "radial-gradient(circle at calc(100% + 1px) 36px, transparent 34px, #000 35px)"
                  : "radial-gradient(circle at -1px 36px, transparent 34px, #000 35px)",
              }}
            >
              <Image src={panel.src} alt="" fill priority sizes="(min-width: 1024px) 50vw, 1px" className="object-cover" />
              <div className="absolute inset-x-4 bottom-4 flex items-end gap-2">
                <div key={quote.quote} className="min-w-0 flex-1 animate-in rounded-2xl bg-black/55 p-4 text-white backdrop-blur-md duration-300 fade-in dark:bg-black/70">
                  <p className="text-sm leading-relaxed">{quote.quote}</p>
                  <p className="mt-3 text-sm font-medium">{quote.name}</p>
                  <p className="text-xs text-white/70">{quote.meta}</p>
                </div>
                <div className="grid gap-2">
                  <button
                    type="button"
                    aria-label="Previous quote"
                    onClick={() => step(-1)}
                    className="inline-flex size-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md hover:bg-black/70"
                  >
                    <ChevronUpIcon className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next quote"
                    onClick={() => step(1)}
                    className="inline-flex size-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md hover:bg-black/70"
                  >
                    <ChevronDownIcon className="size-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
