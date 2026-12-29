import { applyAd } from "@/lib/nearbyEvents";
import { bad, readJson } from "@/lib/http";
import { networkOf } from "@/lib/crowdLimit";
import { tooMany } from "@/lib/rateLimit";

/** A customer saw a banner or tapped it. Body: { id, kind: "view" | "click", d }. Counted once per person per day per kind. (Kept for older app versions; the app now uses /api/nearby/beacon.) */
export async function POST(req) {
  const { id, kind, d } = await readJson(req);
  const r = await applyAd({ net: networkOf(req), id, kind, d });
  if (r.limited) return tooMany(r.limited);
  if (r.invalid) return bad("Invalid ad count");
  return Response.json({ ok: true, counted: r.counted });
}
