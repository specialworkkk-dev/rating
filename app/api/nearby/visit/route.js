import { applyVisit } from "@/lib/nearbyEvents";
import { bad, readJson } from "@/lib/http";
import { getClientIp, hashIp, ipGroup, tooMany } from "@/lib/rateLimit";

/** A phone opened the Nearby Deals app today. Body: { d } (the app's random id). Counted once per phone per day; nothing else is kept. (Kept for older app versions; the app now uses /api/nearby/beacon.) */
export async function POST(req) {
  const ip = hashIp(ipGroup(getClientIp(req)));
  const { d } = await readJson(req);
  const r = await applyVisit({ ip, d });
  if (r.limited) return tooMany(r.limited);
  if (r.invalid) return bad("Invalid visit");
  return Response.json({ ok: true });
}
