// The server side of every Nearby Deals count. Each function is used both by its own route (/api/nearby/tap, visit, ad, react)
// and by the one-request beacon (/api/nearby/beacon), so a count follows the same rules either way.
// Each returns { limited } (too many from this network: seconds to wait), { invalid: true }, or { counted }.
import { createHmac } from "node:crypto";
import { connectDB } from "@/lib/db";
import { adWho, recordAdEvent } from "@/lib/ads";
import { recordTap } from "@/lib/deals";
import { istToday } from "@/lib/dealsCore";
import { recordReaction } from "@/lib/dealReactions";
import { getGuideFlags } from "@/lib/nearbyGuide";
import { cleanEvent, DEVICE_RE } from "@/lib/nearbyEventsCore";
import { memLimit } from "@/lib/memLimit";
import { HOUR, rateLimit } from "@/lib/rateLimit";
import DealVisit from "@/models/DealVisit";

const idHash = (v) => createHmac("sha256", process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || "dev-secret").update(`visit:${v}`).digest("base64url").slice(0, 22);
// The app's own random id keeps two people on one network apart; without it the network itself stands in.
const whoOf = (d, ip) => (typeof d === "string" && DEVICE_RE.test(d) ? `d:${d}` : `ip:${ip}`);
const quick = (key, limit) => {
  const rl = memLimit(key, { limit, windowMs: HOUR }); // quick guard, no database write
  return rl.ok ? null : { limited: rl.retryAfter };
};

/** A customer opened a shop / asked for directions / called. Counted once per person per day. */
export async function applyTap({ ip, slug, kind, d }) {
  const g = quick(`nearbytap:${ip}`, 120);
  if (g) return g;
  if (!cleanEvent(["t", slug, kind])) return { invalid: true };
  if (kind === "arrived" && !(await getGuideFlags()).compass) return { counted: false }; // only counted while the admin has the guide switched on
  // One network (a home, or a whole mobile-data pool) can only add so many counts a day to one shop, so a script
  // that makes up fresh random ids still can't pump a shop's numbers.
  const day = await rateLimit(`nearbytap-day:${ip}:${slug.toLowerCase()}:${kind}`, { limit: 30, windowMs: 24 * HOUR });
  if (!day.ok) return { counted: false };
  return { counted: await recordTap({ slug, kind, who: whoOf(d, ip) }) };
}

/** A phone opened the app today. Counted once per phone per day; nothing else is kept. */
export async function applyVisit({ ip, d }) {
  const g = quick(`nearbyvisit:${ip}`, 30);
  if (g) return g;
  if (typeof d !== "string" || !DEVICE_RE.test(d)) return { invalid: true };
  await connectDB();
  const day = istToday();
  await DealVisit.updateOne({ _id: `${day}:${idHash(d)}` }, { $setOnInsert: { day, createdAt: new Date(), purgeAt: new Date(Date.now() + 120 * 86400e3) } }, { upsert: true }).catch((e) => {
    if (e?.code !== 11000) throw e;
  });
  return { counted: true };
}

/** A customer saw a banner or tapped it. Counted once per person per day per kind. */
export async function applyAd({ ip, id, kind, d }) {
  const g = quick(`nearbyad:${ip}`, 240);
  if (g) return g;
  if (!cleanEvent(["a", id, kind])) return { invalid: true };
  const who = adWho(whoOf(d, ip));
  // One person counts once a day per banner and kind ...
  const once = await rateLimit(`adseen:${id}:${kind}:${who}`, { limit: 1, windowMs: 24 * HOUR });
  if (!once.ok) return { counted: false };
  // ... and one network can only add so many a day to one banner, so a script that makes up random ids can't pump the figures.
  const day = await rateLimit(`adday:${ip}:${id}:${kind}`, { limit: 40, windowMs: 24 * HOUR });
  if (!day.ok) return { counted: false };
  return { counted: await recordAdEvent({ id, kind }) };
}

/** A customer liked, un-liked, shared or opened one product. */
export async function applyReact({ ip, id, kind, d }) {
  const g = quick(`react:${ip}`, 300);
  if (g) return g;
  if (!cleanEvent(["r", id, kind])) return { invalid: true };
  // One network can only add so much to one product a day, so a script making up fresh random ids can't pump a product's numbers.
  const day = await rateLimit(`react-day:${ip}:${id}:${kind}`, { limit: 20, windowMs: 24 * HOUR });
  if (!day.ok) return { counted: false };
  return { counted: await recordReaction({ dealId: id, kind, who: whoOf(d, ip) }) };
}
