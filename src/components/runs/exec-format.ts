import { formatDuration } from "@/lib/format";

/** "Nov 25, 11:04:26" — the executions views' date format (n8n-style). */
export function formatExecDate(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return `${date}, ${time}`;
}

export type ExecTone = "success" | "error" | "neutral";

/** The status line under a run: "Succeeded in 30.3s" / "Error in 379ms". */
export function statusLine(status: string, durationMs: number | null): { text: string; tone: ExecTone } {
  const dur = durationMs === null ? "" : ` in ${formatDuration(durationMs)}`;
  switch (status) {
    case "success":
      return { text: `Succeeded${dur}`, tone: "success" };
    case "error":
    case "interrupted":
      return { text: status === "interrupted" ? `Interrupted${dur}` : `Error${dur}`, tone: "error" };
    case "stopped":
      return { text: `Canceled${dur}`, tone: "neutral" };
    case "running":
      return { text: "Running", tone: "neutral" };
    case "waiting":
      return { text: "Waiting", tone: "neutral" };
    default:
      return { text: status, tone: "neutral" };
  }
}

/** The one-word status for the global table: Success / Error / Canceled… */
export function statusWord(status: string): string {
  switch (status) {
    case "success":
      return "Success";
    case "error":
    case "interrupted":
      return "Error";
    case "stopped":
      return "Canceled";
    case "running":
      return "Running";
    case "waiting":
      return "Waiting";
    default:
      return status;
  }
}
