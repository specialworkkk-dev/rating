import { adWho, recordAdEvent } from "@/lib/ads";
import { AD_ID_RE, AD_KINDS } from "@/lib/adsCore";
import { bad, readJson } from "@/lib/http";
import { memLimit } from "@/lib/memLimit";
import { getClientIp, hashIp, HOUR, ipGroup, rateLimit, tooMany } from "@/lib/rateLimit";

/** A customer saw a banner or tapped it. Body: { id, kind: "view" | "click", d }. Counted once per person per day per kind. */
export async function POST(req) {
  const ip = hashIp(ipGroup(getClientIp(req)));
  const rl = memLimit(`nearbyad:${ip}`, { limit: 240, windowMs: HOUR }); // quick guard, no database write
  if (!rl.ok) return tooMany(rl.retryAfter);
  const { id, kind, d } = await readJson(req);
  if (typeof id !== "string" || !AD_ID_RE.test(id) || !AD_KINDS.includes(kind)) return bad("Invalid ad count");
  // The app's own random id keeps two people on one network apart; without it the network itself stands in.
  const who = adWho(typeof d === "string" && /^[A-Za-z0-9_-]{16,40}$/.test(d) ? `d:${d}` : `ip:${ip}`);
  // One person counts once a day per banner and kind ...
  const once = await rateLimit(`adseen:${id}:${kind}:${who}`, { limit: 1, windowMs: 24 * HOUR });
  if (!once.ok) return Response.json({ ok: true, counted: false });
  // ... and one network can only add so many a day to one banner, so a script that makes up random ids can't pump the figures.
  const day = await rateLimit(`adday:${ip}:${id}:${kind}`, { limit: 40, windowMs: 24 * HOUR });
  if (!day.ok) return Response.json({ ok: true, counted: false });
  const counted = await recordAdEvent({ id, kind });
  return Response.json({ ok: true, counted });
}
