/**
 * The viewer's time zone, for server-rendered dates and "per day" charts.
 *
 * The browser saves its zone in a cookie (see `TimeZoneCookie`). Without it the
 * server would use its own zone, which is UTC on most hosts, and a run at 2 AM
 * in Dhaka would show up on the previous day.
 */
export const TIME_ZONE_COOKIE = "tz";

/** An IANA zone name such as "Asia/Dhaka", or "UTC". The cookie is user input, so it is checked. */
export function safeTimeZone(value: string | null | undefined): string {
  if (!value || value.length > 64 || !/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(value)) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
}

/** "2026-11-18": the calendar day `date` falls on in `timeZone`. */
export function dayIn(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Calendar arithmetic on "YYYY-MM-DD" days (no time zone involved). */
export function addDays(day: string, count: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);
}

/** A short name for the zone, such as "GMT+6", "EST" or "UTC". */
export function zoneLabel(timeZone: string, date = new Date()) {
  if (timeZone === "UTC") return "UTC";
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" }).formatToParts(date);
  return parts.find((p) => p.type === "timeZoneName")?.value ?? timeZone;
}
