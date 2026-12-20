import { bad, readJson } from "@/lib/http";
import { isDayKey } from "@/lib/burnWindow";
import { requireApiRole } from "@/lib/session";
import { resolveMissedDay, runDailyBurns } from "@/lib/token";

export const maxDuration = 60;

/**
 * Admin: run the RBT burn now for any due days (also retries failed ones). Never burns a day twice.
 * With { day, action: "burn" | "skip" }: decide one MISSED day (older than the 60-day automatic window).
 */
export async function POST(req) {
  const { error } = await requireApiRole("admin");
  if (error) return error;
  const body = await readJson(req);
  if (body.day === undefined && body.action === undefined) {
    try {
      return Response.json(await runDailyBurns());
    } catch (err) {
      return Response.json({ status: "error", error: String(err?.shortMessage || err?.message || err).slice(0, 300) });
    }
  }
  if (!isDayKey(body.day)) return bad("Invalid day");
  if (body.action !== "burn" && body.action !== "skip") return bad("Action must be burn or skip");
  let r;
  try {
    r = await resolveMissedDay(body.day, body.action);
  } catch (err) {
    r = { day: body.day, status: "failed", error: String(err?.shortMessage || err?.message || err).slice(0, 300) };
  }
  return Response.json(r, { status: r.status === "refused" ? 409 : 200 });
}
