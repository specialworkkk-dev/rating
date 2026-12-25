import { recordTap } from "@/lib/deals";
import { getGuideFlags } from "@/lib/nearbyGuide";
import { DEAL_KINDS } from "@/lib/dealsCore";
import { SLUG_RE } from "@/lib/shopInput";
import { bad, readJson } from "@/lib/http";
import { memLimit } from "@/lib/memLimit";
import { getClientIp, hashIp, HOUR, ipGroup, rateLimit, tooMany } from "@/lib/rateLimit";

/** A customer opened a shop / asked for directions / called. Body: { slug, kind, d }. Counted once per person per day. */
export async function POST(req) {
  const ip = hashIp(ipGroup(getClientIp(req)));
  const rl = memLimit(`nearbytap:${ip}`, { limit: 120, windowMs: HOUR }); // quick guard, no database write
  if (!rl.ok) return tooMany(rl.retryAfter);
  const { slug, kind, d } = await readJson(req);
  if (typeof slug !== "string" || slug.length > 60 || !SLUG_RE.test(slug.toLowerCase()) || !DEAL_KINDS.includes(kind)) return bad("Invalid tap");
  if (kind === "arrived" && !(await getGuideFlags()).compass) return Response.json({ ok: true, counted: false }); // only counted while the admin has the guide switched on
  // The app's own random id keeps two people on one network apart; without it the network itself stands in.
  const who = typeof d === "string" && /^[A-Za-z0-9_-]{16,40}$/.test(d) ? `d:${d}` : `ip:${ip}`;
  // One network (a home, or a whole mobile-data pool) can only add so many counts a day to one shop, so a script
  // that makes up fresh random ids still can't pump a shop's numbers.
  const day = await rateLimit(`nearbytap-day:${ip}:${slug.toLowerCase()}:${kind}`, { limit: 30, windowMs: 24 * HOUR });
  if (!day.ok) return Response.json({ ok: true, counted: false });
  const counted = await recordTap({ slug, kind, who });
  return Response.json({ ok: true, counted });
}
