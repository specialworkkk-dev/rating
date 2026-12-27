import { applyReact } from "@/lib/nearbyEvents";
import { bad, readJson } from "@/lib/http";
import { getClientIp, hashIp, ipGroup, tooMany } from "@/lib/rateLimit";

/**
 * A customer liked (saved), un-liked, shared or opened one product. Body: { id, kind, d }.
 * Counted once per person (a like) or once per person per day (a click, a share). No personal data is stored. Likes are sent at once;
 * clicks and shares travel in the app's batch (/api/nearby/beacon).
 */
export async function POST(req) {
  const ip = hashIp(ipGroup(getClientIp(req)));
  const { id, kind, d } = await readJson(req);
  const r = await applyReact({ ip, id, kind, d });
  if (r.limited) return tooMany(r.limited);
  if (r.invalid) return bad("Invalid");
  return Response.json({ ok: true, counted: r.counted });
}
