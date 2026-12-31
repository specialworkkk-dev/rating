import { answerSoon } from "@/lib/cronAnswer";
import { cronAuthorized, ownAddress } from "@/lib/cronAuth";
import { runSlot } from "@/lib/nearbyPush";
import { PUSH_SLOTS } from "@/lib/nearbyPushCore";

export const maxDuration = 300; // with very many phones; lib/nearbyPush.js stops in time, and the next call carries on
export const dynamic = "force-dynamic";

const answer = (r) => (r.error ? Response.json({ ...r, slots: PUSH_SLOTS.map((s) => `${s.id} ${s.time}`) }, { status: 400 }) : Response.json(r));

/**
 * Sends one time-of-day notification of the Nearby Deals app. Call it at each slot's time (India time) with the cron secret:
 *   /api/cron/nearby-push?slot=morning (07:30)  breakfast (08:45)  lunch (12:30)  dinner (19:30)
 * Add &dry=1 to see who would get what, without sending anything. Calling it twice is safe; a phone is handled once a day per slot.
 * With more phones than one call can reach, the reminders job (or calling this again) goes on where it stopped. A call that takes long answers { status: "running" }.
 */
export async function GET(req) {
  if (!cronAuthorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const slot = sp.get("slot") || "";
  if (sp.get("dry") === "1") return answer(await runSlot(slot, { dry: true }));
  return answerSoon(runSlot(slot, { origin: ownAddress(req) }), answer);
}
