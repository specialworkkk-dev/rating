// The "Needs attention" list for Admin → Deals (database side). The rules are in lib/dealsAttentionCore.js.
import { connectDB } from "@/lib/db";
import { countFlags, flagsFor, pinOutliers, worstLevel } from "@/lib/dealsAttentionCore";
import { istToday } from "@/lib/dealsCore";
import Deal from "@/models/Deal";
import DealsAccess from "@/models/DealsAccess";
import RateLimit from "@/models/RateLimit";
import Shop from "@/models/Shop";

const KEEP_MS = 30_000;
let kept = null; // { at, data }: the last list, so the chips, the search and the pages of the open screen don't read every shop again

/**
 * { rows, counts, total, at }: every shop in the Nearby Deals app (or with a products link), worst first, each with its flags; read at `at`.
 * `since`: a list of the last 30 seconds will do, but not one from before that moment (the open screen's own list), or a shop just put right would come back.
 */
export function attentionRows({ since = null } = {}) {
  if (since !== null && kept && kept.at >= since && Date.now() - kept.at < KEEP_MS) return kept.data;
  const at = Date.now();
  const mine = { at, data: readAll().then((list) => ({ ...list, at })) };
  kept = mine;
  mine.data.catch(() => kept === mine && (kept = null));
  return mine.data;
}

const SHOP = "name slug status trialEndsAt paidUntil dealsLimit dealsFee dealsDue dealsStop pausedAt updatedAt dealsPhoto publicPhone dealsLocation";

async function readAll() {
  await connectDB();
  const now = new Date();
  const today = istToday(now);
  const [inApp, accessDocs, live, fails] = await Promise.all([
    Shop.find({ dealsLimit: { $gt: 0 } }).select(SHOP).lean(),
    DealsAccess.find({}).select("_id on hash setAt lastSeenAt appAt newScreen").lean(),
    Deal.aggregate([{ $match: { endsAt: { $gte: now }, hidden: { $ne: true } } }, { $group: { _id: "$shopId", n: { $sum: 1 } } }]),
    // A vendor with 5 or more wrong passwords in the last 15 minutes (see lib/dealsLockout.js: the counter is "dlfail:<network>:<slug>").
    RateLimit.find({ _id: /^dlfail:/, count: { $gte: 5 }, expiresAt: { $gt: now } }).select("_id").lean(),
  ]);
  const access = new Map(accessDocs.map((a) => [String(a._id), a]));
  // Shops that only have a products link (no products allowed any more) belong on the list too.
  const have = new Set(inApp.map((s) => String(s._id)));
  const others = accessDocs.filter((a) => !have.has(String(a._id))).map((a) => a._id);
  const shops = [...inApp];
  for (let i = 0; i < others.length; i += 5000) shops.push(...(await Shop.find({ _id: { $in: others.slice(i, i + 5000) } }).select(SHOP).lean()));
  shops.sort((a, b) => (String(a._id) < String(b._id) ? 1 : -1)); // the newest shops first
  const liveBy = new Map(live.map((l) => [String(l._id), l.n]));
  const trouble = new Set(fails.map((f) => String(f._id).split(":").slice(2).join(":")));

  const items = shops.map((s) => {
    const a = access.get(String(s._id));
    const loc = Number.isFinite(s.dealsLocation?.lat) && Number.isFinite(s.dealsLocation?.lng) ? { lat: s.dealsLocation.lat, lng: s.dealsLocation.lng } : null;
    return {
      id: String(s._id),
      name: s.name,
      slug: s.slug,
      status: s.status,
      trialEndsAt: s.trialEndsAt,
      paidUntil: s.paidUntil,
      dealsLimit: s.dealsLimit || 0,
      dealsFee: s.dealsFee,
      dealsDue: s.dealsDue,
      dealsStop: s.dealsStop,
      pausedAt: s.pausedAt,
      updatedAt: s.updatedAt,
      dealsPhoto: s.dealsPhoto,
      publicPhone: s.publicPhone,
      area: s.dealsLocation?.area || "",
      loc,
      liveCount: liveBy.get(String(s._id)) || 0,
      lari: Boolean(a?.hash),
      access: a ? { exists: Boolean(a.hash), on: Boolean(a.on), setAt: a.setAt || null, lastSeenAt: a.lastSeenAt || null, appAt: a.appAt || null } : null,
      trouble: trouble.has(s.slug),
    };
  });
  const off = pinOutliers(items);
  const rows = items
    .map((s) => ({ ...s, flags: flagsFor(s, { now, today, off }) }))
    .map((r) => ({
      id: r.id,
      name: r.name,
      area: r.area,
      lari: r.lari,
      live: r.liveCount,
      hasApp: Boolean(r.access?.appAt),
      lastSeenAt: r.access?.lastSeenAt ? new Date(r.access.lastSeenAt).toISOString() : null,
      flags: r.flags,
    }))
    .sort((a, b) => worstLevel(a.flags) - worstLevel(b.flags) || b.flags.length - a.flags.length || a.name.localeCompare(b.name));
  return { rows, counts: countFlags(rows), total: rows.length };
}
