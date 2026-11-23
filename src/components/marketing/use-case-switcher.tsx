"use client";

import {
  BotIcon,
  CalculatorIcon,
  CloudSunIcon,
  GitForkIcon,
  GitPullRequestIcon,
  GlobeIcon,
  ClockIcon,
  MessageSquareIcon,
  PlayIcon,
  SquareIcon,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { USE_CASES } from "@/lib/marketing";
import { cn } from "@/lib/utils";

const PHOTOS: Record<string, string> = {
  support: "/marketing/support.jpg",
  research: "/marketing/research.jpg",
  engineering: "/marketing/engineering.jpg",
  operations: "/marketing/operations.jpg",
};

const STEP_ICONS: Record<string, LucideIcon[]> = {
  support: [PlayIcon, GitForkIcon, BotIcon, SquareIcon],
  research: [MessageSquareIcon, BotIcon, GlobeIcon, CalculatorIcon, SquareIcon],
  engineering: [GitPullRequestIcon, BotIcon, GlobeIcon, SquareIcon],
  operations: [PlayIcon, BotIcon, CloudSunIcon, ClockIcon, SquareIcon],
};

export function UseCaseSwitcher() {
  const [id, setId] = useState(USE_CASES[0].id);
  const current = USE_CASES.find((item) => item.id === id) ?? USE_CASES[0];
  const icons = STEP_ICONS[current.id] ?? [];

  return (
    <section className="mx-auto max-w-6xl px-4 py-16">
      <div className="flex gap-5 overflow-x-auto" role="tablist" aria-label="Example builds">
        {USE_CASES.map((item) => {
          const selected = item.id === current.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setId(item.id)}
              className={cn(
                "shrink-0 border-b-2 pb-2 text-[13px] tracking-[0.14em] uppercase",
                selected ? "border-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {item.role}
            </button>
          );
        })}
      </div>
      <div className="mt-6 grid items-center gap-8 overflow-hidden rounded-[28px] bg-[#161616] p-4 text-[#fafafa] sm:p-8 lg:grid-cols-[180px_1fr_auto]">
        <Image
          src={PHOTOS[current.id]}
          alt=""
          width={864}
          height={1152}
          sizes="180px"
          className="aspect-[3/4] w-full max-w-[180px] rounded-[20px] object-cover"
        />
        <div>
          <h3 className="text-3xl font-medium tracking-tight sm:text-4xl">{current.title}</h3>
          <p className="mt-4 max-w-md text-[#fafafa]/70">{current.body}</p>
          <Link href={current.href} className="mt-6 inline-block text-[13px] tracking-[0.12em] text-[#ffbcca] uppercase hover:underline">
            Open this template
          </Link>
        </div>
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-1">
          {current.steps.map((step, index) => {
            const Icon = icons[index] ?? BotIcon;
            return (
              <li key={step} className="flex items-center gap-3 text-sm">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Icon className="size-4" />
                </span>
                {step}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
