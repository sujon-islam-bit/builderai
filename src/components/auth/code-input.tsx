"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A 6-digit code field drawn as six boxes.
 *
 * The boxes are only drawn: typing goes into one transparent <input> laid on top.
 * Keeping a single input means paste ("Your code is 123456" works too), the browser's
 * "code from email" autofill (autocomplete="one-time-code"), password managers and
 * screen readers all work, with no focus juggling between boxes.
 */
export function CodeInput({
  value,
  onChange,
  onComplete,
  length = 6,
  invalid = false,
  autoFocus = false,
  label = "Verification code",
}: {
  value: string;
  onChange: (value: string) => void;
  /** Called once every digit is in, whether typed, pasted or autofilled. */
  onComplete?: (value: string) => void;
  length?: number;
  invalid?: boolean;
  autoFocus?: boolean;
  label?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  // The box the next digit goes into (the last box once the code is full).
  const activeIndex = Math.min(value.length, length - 1);

  // Digits are always added at the end, whichever box was clicked.
  function keepCaretAtEnd() {
    const input = inputRef.current;
    if (input && input.selectionStart !== input.value.length) {
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }

  return (
    <div className="relative">
      <div aria-hidden className="grid gap-2" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}>
        {Array.from({ length }, (_, index) => {
          const char = value[index] ?? "";
          const isActive = focused && index === activeIndex;
          return (
            <div
              key={index}
              className={cn(
                "flex aspect-[5/6] max-h-16 items-center justify-center rounded-xl border bg-background text-2xl font-medium tabular-nums shadow-xs transition-[border-color,box-shadow] dark:bg-white/[0.03]",
                char ? "border-foreground/30" : "border-input",
                isActive && "border-brand ring-4 ring-brand/15",
                invalid && "border-destructive ring-0",
              )}
            >
              {char || (isActive && <span className="h-7 w-px animate-pulse bg-foreground" />)}
            </div>
          );
        })}
      </div>
      <input
        ref={inputRef}
        aria-label={label}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(event) => {
          const next = event.target.value.replace(/\D/g, "").slice(0, length);
          onChange(next);
          if (next.length === length && next !== value) onComplete?.(next);
        }}
        onFocus={() => {
          setFocused(true);
          keepCaretAtEnd();
        }}
        onBlur={() => setFocused(false)}
        onSelect={keepCaretAtEnd}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        autoFocus={autoFocus}
        spellCheck={false}
        // 16px text keeps iOS from zooming in on focus; the text itself stays invisible.
        className="absolute inset-0 h-full w-full bg-transparent text-center text-[16px] text-transparent caret-transparent outline-none selection:bg-transparent"
      />
    </div>
  );
}

/** "Resend code" cool-down: call `start()` after a code is sent, show `secondsLeft` until it reaches 0. */
export function useResendCooldown(seconds = 30) {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  return { secondsLeft, start: () => setSecondsLeft(seconds) };
}
