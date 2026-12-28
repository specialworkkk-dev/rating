// The "Needs attention" list for Admin → Deals (database side). The rules are in lib/dealsAttentionCore.js.
import { connectDB } from "@/lib/db";
import { countFlags, flagsFor, pinOutliers, worstLevel } from "@/lib/dealsAttentionCore";
import { istToday } from "@/lib/dealsCore";
import Deal from "@/models/Deal";
import DealsAccess from "@/models/DealsAccess";
import RateLimit from "@/models/RateLimit";
import Shop from "@/models/Shop";

const MAX_ROWS = 1500;

/** { rows, counts, total, capped }: every shop in the Nearby Deals app (or with a products link), worst first, each with its flags. */
export async function attentionRows() {
  await connectDB();
  const now = new Date();
  const today = istToday(now);
  const accessDocs = await DealsAccess.find({}).select("_id on hash setAt lastSeenAt newScreen").lean();
  const access = new Map(accessDocs.map((a) => [String(a._id), a]));
  const shops = await Shop.find({ $or: [{ dealsLimit: { $gt: 0 } }, { _id: { $in: accessDocs.map((a) => a._id) } }] })
    .select("name slug status trialEndsAt paidUntil dealsLimit dealsFee dealsDue dealsPhoto publicPhone dealsLocation")
    .sort({ _id: -1 }) // the newest shops first, so with more than the cap the dropped ones are always the oldest, never a random few
    .limit(MAX_ROWS + 1)
    .lean();
  const capped = shops.length > MAX_ROWS;
  if (capped) shops.length = MAX_ROWS;
  const ids = shops.map((s) => s._id);

  const [live, fails] = await Promise.all([
    Deal.aggregate([{ $match: { shopId: { $in: ids }, endsAt: { $gte: now }, hidden: { $ne: true } } }, { $group: { _id: "$shopId", n: { $sum: 1 } } }]),
    // A vendor with 5 or more wrong passwords in the last 15 minutes (see lib/dealsLockout.js: the counter is "dlfail:<network>:<slug>").
    RateLimit.find({ _id: /^dlfail:/, count: { $gte: 5 }, expiresAt: { $gt: now } }).select("_id").lean(),
  ]);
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
      dealsPhoto: s.dealsPhoto,
      publicPhone: s.publicPhone,
      area: s.dealsLocation?.area || "",
      loc,
      liveCount: liveBy.get(String(s._id)) || 0,
      lari: Boolean(a?.hash),
      access: a ? { exists: Boolean(a.hash), on: Boolean(a.on), setAt: a.setAt || null, lastSeenAt: a.lastSeenAt || null } : null,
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
      lastSeenAt: r.access?.lastSeenAt ? new Date(r.access.lastSeenAt).toISOString() : null,
      flags: r.flags,
    }))
    .sort((a, b) => worstLevel(a.flags) - worstLevel(b.flags) || b.flags.length - a.flags.length || a.name.localeCompare(b.name));
  return { rows, counts: countFlags(rows), total: rows.length, capped };
}
