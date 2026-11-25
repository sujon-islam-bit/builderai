import { runDueTriggers } from "@/lib/triggers/engine";

/**
 * POST /api/triggers/tick — fired every few minutes by a tiny external
 * pinger (cron-job.org / QStash). Protected by the CRON_SECRET env var:
 * the pinger sends it in the `x-cron-secret` header. Fires every schedule
 * trigger whose time has come and reports the outcomes.
 */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is not set on the server." }, { status: 503 });
  if (request.headers.get("x-cron-secret") !== secret) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const result = await runDueTriggers(new Date());
  return Response.json({ ok: true, ...result });
}
