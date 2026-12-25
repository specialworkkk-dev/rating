import { cronAuthorized } from "@/lib/cronAuth";
import { runSlot } from "@/lib/nearbyPush";
import { PUSH_SLOTS } from "@/lib/nearbyPushCore";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Sends one time-of-day notification of the Nearby Deals app. Call it at each slot's time (India time) with the cron secret:
 *   /api/cron/nearby-push?slot=morning (07:30)  breakfast (08:45)  lunch (12:30)  dinner (19:30)
 * Add &dry=1 to see who would get what, without sending anything. Calling it twice is safe; a phone is handled once a day per slot.
 */
export async function GET(req) {
  if (!cronAuthorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const result = await runSlot(sp.get("slot") || "", { dry: sp.get("dry") === "1" });
  if (result.error) return Response.json({ ...result, slots: PUSH_SLOTS.map((s) => `${s.id} ${s.time}`) }, { status: 400 });
  return Response.json(result);
}
