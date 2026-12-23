import { recordReaction } from "@/lib/dealReactions";
import { REACT_KINDS } from "@/lib/dealReactionsCore";
import { bad, readJson } from "@/lib/http";
import { memLimit } from "@/lib/memLimit";
import { getClientIp, hashIp, HOUR, ipGroup, rateLimit, tooMany } from "@/lib/rateLimit";

/**
 * A customer liked (saved), un-liked, shared or opened one product. Body: { id, kind, d }.
 * Counted once per person (a like) or once per person per day (a click, a share). No personal data is stored.
 */
export async function POST(req) {
  const ip = hashIp(ipGroup(getClientIp(req)));
  const quick = memLimit(`react:${ip}`, { limit: 300, windowMs: HOUR }); // a quick guard that costs no database write
  if (!quick.ok) return tooMany(quick.retryAfter);
  const { id, kind, d } = await readJson(req);
  if (typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id) || !REACT_KINDS.includes(kind)) return bad("Invalid");
  // The app's own random id keeps two people on one network apart; without it the network itself stands in.
  const who = typeof d === "string" && /^[A-Za-z0-9_-]{16,40}$/.test(d) ? `d:${d}` : `ip:${ip}`;
  // One network can only add so much to one product a day, so a script making up fresh random ids can't pump a product's numbers.
  const day = await rateLimit(`react-day:${ip}:${id}:${kind}`, { limit: 20, windowMs: 24 * HOUR });
  if (!day.ok) return Response.json({ ok: true, counted: false });
  const counted = await recordReaction({ dealId: id, kind, who });
  return Response.json({ ok: true, counted });
}
