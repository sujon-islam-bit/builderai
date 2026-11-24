import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Runs per day, stacked: failed runs (the thing to watch) in red on top of all
 * other runs in a recessive gray. "Emphasis" form: one accent hue + gray.
 *
 * Plain HTML/CSS, no chart library. Each column is focusable and shows a tooltip
 * on hover or keyboard focus; the same numbers are in the table view below it.
 * Colors were checked with the dataviz palette validator (red vs gray passes the
 * color-blind separation check in light and dark mode).
 */

export interface DayRuns {
  /** "2026-11-17": a calendar day in the viewer's time zone */
  day: string;
  success: number;
  errors: number;
  /** Stopped, running or interrupted */
  other: number;
}

const FAILED = "bg-[#d03b3b]";
const OTHER = "bg-[#a8a8a3] dark:bg-[#838279]";

/** Round the top of the scale up to a clean number: 4, 5, 10, 20, 50, 100… */
function niceMax(value: number) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 5, 10]) if (step * power >= value) return step * power;
  return 10 * power;
}

function dayLabel(day: string, style: "short" | "long" = "short") {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(style === "long" ? { weekday: "short" } : {}),
    timeZone: "UTC",
  });
}

export function RunsChart({ data }: { data: DayRuns[] }) {
  const max = niceMax(Math.max(0, ...data.map((d) => d.success + d.errors + d.other)));
  const ticks = [max, max / 2, 0];
  const labelEvery = data.length <= 7 ? 1 : data.length <= 31 ? 5 : 15;

  return (
    <figure className="@container m-0">
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-[2px]", FAILED)} aria-hidden /> Failed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-[2px]", OTHER)} aria-hidden /> Succeeded or stopped
        </span>
      </figcaption>

      <div className="mt-4 flex gap-3">
        {/* Y axis: clean round ticks, muted ink. */}
        <div className="flex h-44 flex-col justify-between text-right text-[11px] text-muted-foreground tabular-nums" aria-hidden>
          {ticks.map((tick) => (
            <span key={tick} className="-my-1.5 leading-3">
              {Number.isInteger(tick) ? tick.toLocaleString("en-US") : ""}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          {/* Hairline gridlines: recessive, solid. */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-44" aria-hidden>
            {ticks.map((tick, i) => (
              <div key={tick} className={cn("absolute inset-x-0 border-t", i === ticks.length - 1 ? "border-foreground/25" : "border-border")} style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} />
            ))}
          </div>

          <div className="relative flex h-44 items-end justify-between gap-[2px]">
            {data.map((d, index) => {
              const total = d.success + d.errors + d.other;
              const rest = d.success + d.other;
              const align = index < data.length * 0.2 ? "left-0" : index > data.length * 0.8 ? "right-0" : "left-1/2 -translate-x-1/2";
              return (
                <div key={d.day} className="group relative flex h-full min-w-0 flex-1 justify-center">
                  {/* The hit target is the whole day slot, not just the painted bar. */}
                  <button
                    type="button"
                    className="flex h-full w-full max-w-6 flex-col justify-end gap-[2px] rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`${dayLabel(d.day, "long")}: ${plural(total, "run")}, ${d.errors} failed`}
                  >
                    {d.errors > 0 && (
                      <span className={cn("block w-full rounded-t-[4px] transition-opacity group-hover:opacity-80", FAILED)} style={{ height: `${(d.errors / max) * 100}%` }} />
                    )}
                    {rest > 0 && (
                      <span
                        className={cn("block w-full transition-opacity group-hover:opacity-80", OTHER, d.errors === 0 && "rounded-t-[4px]")}
                        style={{ height: `${(rest / max) * 100}%` }}
                      />
                    )}
                  </button>
                  {/* Tooltip: values lead, labels follow; short strokes key the series. */}
                  <div
                    role="tooltip"
                    className={cn(
                      "pointer-events-none absolute bottom-full z-10 mb-2 hidden w-max min-w-36 rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md group-focus-within:block group-hover:block",
                      align,
                    )}
                  >
                    <p className="text-muted-foreground">{dayLabel(d.day, "long")}</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums">
                      {total} {total === 1 ? "run" : "runs"}
                    </p>
                    <ul className="mt-1.5 grid gap-1">
                      <li className="flex items-center gap-2">
                        <span className={cn("h-0.5 w-3 rounded-full", FAILED)} aria-hidden />
                        <span className="font-semibold tabular-nums">{d.errors}</span> failed
                      </li>
                      <li className="flex items-center gap-2">
                        <span className={cn("h-0.5 w-3 rounded-full", OTHER)} aria-hidden />
                        <span className="font-semibold tabular-nums">{d.success}</span> succeeded
                        {d.other > 0 && (
                          <>
                            , <span className="font-semibold tabular-nums">{d.other}</span> stopped
                          </>
                        )}
                      </li>
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>

          {/* X axis labels: on a phone only every other label shows, so they don't run together. */}
          <div className="mt-2 flex justify-between gap-[2px] text-[11px] text-muted-foreground" aria-hidden>
            {data.map((d, index) => {
              const last = index === data.length - 1;
              const labeled = last || (index % labelEvery === 0 && data.length - 1 - index >= labelEvery / 2);
              const narrowLabeled = last || (index % (labelEvery * 2) === 0 && data.length - 1 - index >= labelEvery);
              return (
                <span
                  key={d.day}
                  className={cn("flex min-w-0 flex-1 justify-center overflow-visible whitespace-nowrap", !narrowLabeled && "@max-md:invisible")}
                >
                  {last ? "Today" : labeled ? dayLabel(d.day) : ""}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Table view: every number is reachable without hovering. */}
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Show as table</summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-lg border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-1.5 font-medium">Day</th>
                <th className="px-3 py-1.5 text-right font-medium">Succeeded</th>
                <th className="px-3 py-1.5 text-right font-medium">Failed</th>
                <th className="px-3 py-1.5 text-right font-medium">Stopped</th>
                <th className="px-3 py-1.5 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y tabular-nums">
              {[...data].reverse().map((d) => (
                <tr key={d.day}>
                  <td className="px-3 py-1.5">{dayLabel(d.day, "long")}</td>
                  <td className="px-3 py-1.5 text-right">{d.success}</td>
                  <td className="px-3 py-1.5 text-right">{d.errors}</td>
                  <td className="px-3 py-1.5 text-right">{d.other}</td>
                  <td className="px-3 py-1.5 text-right font-medium">{d.success + d.errors + d.other}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
