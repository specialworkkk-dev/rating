import { applyTap } from "@/lib/nearbyEvents";
import { bad, readJson } from "@/lib/http";
import { networkOf } from "@/lib/crowdLimit";
import { tooMany } from "@/lib/rateLimit";

/** A customer opened a shop / asked for directions / called. Body: { slug, kind, d }. Counted once per person per day. (The app now sends these in one batch to /api/nearby/beacon; this stays for older app versions.) */
export async function POST(req) {
  const { slug, kind, d } = await readJson(req);
  const r = await applyTap({ net: networkOf(req), slug, kind, d });
  if (r.limited) return tooMany(r.limited);
  if (r.invalid) return bad("Invalid tap");
  return Response.json({ ok: true, counted: r.counted });
}
