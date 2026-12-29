import { applyBatch } from "@/lib/nearbyEvents";
import { mayAsk, networkOf } from "@/lib/crowdLimit";
import { parseBeacon } from "@/lib/nearbyEventsCore";
import { readJson } from "@/lib/http";
import { tooMany } from "@/lib/rateLimit";

/**
 * The Nearby Deals app's counts for one visit in ONE request. Body: { d, e: [["v"], ["t", slug, kind], ["r", id, kind], ["a", id, kind], ["n", code]] }.
 * Every count follows exactly the same rules as its own endpoint (once per person per day, limits per phone and network); events that are not
 * valid or are over a limit are skipped quietly. Answer: { ok, n } (how many were counted).
 */
export async function POST(req) {
  const net = networkOf(req);
  const { d, events } = parseBeacon(await readJson(req));
  const rl = mayAsk("beacon", net, d); // quick guard, no database write
  if (!rl.ok) return tooMany(rl.retryAfter);
  try {
    return Response.json({ ok: true, n: await applyBatch({ net, d, events }) });
  } catch (err) {
    // A database hiccup on any count is reported as a failure so the app keeps the batch and tries again later (counts are once a day, so a repeat is harmless).
    console.error("[beacon] not counted:", err?.message);
    return Response.json({ error: "Try again" }, { status: 503 });
  }
}
