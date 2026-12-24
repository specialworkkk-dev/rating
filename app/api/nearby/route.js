import { getAdsCached } from "@/lib/ads";
import { getNearby, getNearbyCached } from "@/lib/deals";
import { bad } from "@/lib/http";
import { memLimit } from "@/lib/memLimit";
import { getClientIp, hashIp, ipGroup, MINUTE, tooMany } from "@/lib/rateLimit";

/**
 * Shops with discounted products. The app calls it with no position, so one shared answer serves everyone
 * and the customer's position stays on their phone. (lat, lng and q are still accepted for other callers.)
 */
export async function GET(req) {
  // The answer is shared and cached, so the guard is in memory (no database write per app open).
  const rl = memLimit(`nearby:${hashIp(ipGroup(getClientIp(req)))}`, { limit: 90, windowMs: MINUTE });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const sp = new URL(req.url).searchParams;
  const has = sp.get("lat") != null && sp.get("lng") != null && sp.get("lat") !== "" && sp.get("lng") !== "";
  const lat = has ? Number(sp.get("lat")) : null;
  const lng = has ? Number(sp.get("lng")) : null;
  if (has && (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)) return bad("That position isn’t valid");
  const q = (sp.get("q") || "").slice(0, 60);
  const plain = !has && !q;
  const [shops, ads] = await Promise.all([plain ? getNearbyCached() : getNearby({ lat, lng, q }), plain ? getAdsCached() : []]);
  return Response.json({ shops, ads }, { headers: { "Cache-Control": "public, max-age=20, s-maxage=30, stale-while-revalidate=30" } });
}
