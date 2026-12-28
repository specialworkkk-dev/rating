import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { dailySeries, liveDaysIn, pickGroups, rankProducts, scoreOf, windowKeys } from "@/lib/trendingCore";
import Deal from "@/models/Deal";
import DealListing from "@/models/DealListing";
import DealStat from "@/models/DealStat";
import Shop from "@/models/Shop";

/**
 * The most, medium and least trending products over the last `days` days.
 * Totals come from one grouped query; the day-by-day figures are read only for the few products that are shown.
 * `removed`: also rank products the owner has since removed (their counts are kept, their photo is not).
 */
async function loadTrending({ days, minLive, removed, now, full = false }) {
  await connectDB();
  const today = istToday(now);
  const keys = windowKeys(today, days);
  const start = keys[0];
  const startAt = new Date(`${start}T00:00:00+05:30`);

  const [deals, totals] = await Promise.all([
    // Products listed at some point in the window (hidden ones can't be reacted to, so they're left out).
    Deal.find({ endsAt: { $gte: startAt }, hidden: { $ne: true } }).select("name imageUrl shopId createdAt endsAt oldPrice newPrice percent").lean(),
    DealStat.aggregate([
      { $match: { day: { $gte: start } } },
      { $group: { _id: "$dealId", shopId: { $first: "$shopId" }, name: { $last: "$name" }, likes: { $sum: "$likes" }, unlikes: { $sum: "$unlikes" }, shares: { $sum: "$shares" }, first: { $min: "$day" }, last: { $max: "$day" } } },
    ]),
  ]);

  const tot = new Map(totals.map((t) => [String(t._id), t]));
  const items = [];
  const seen = new Set();
  for (const d of deals) {
    const id = String(d._id);
    seen.add(id);
    const t = tot.get(id) || {};
    const from = istToday(d.createdAt);
    const to = istToday(new Date(Math.min(d.endsAt.getTime(), now.getTime())));
    items.push({ id, name: d.name, imageUrl: d.imageUrl || null, shopId: String(d.shopId), removed: false, from, to, ended: d.endsAt < now, oldPrice: d.oldPrice ?? null, newPrice: d.newPrice ?? null, percent: d.percent ?? null, ...scoreOf(t, liveDaysIn(keys, from, to)) });
  }
  if (removed) {
    const gone = totals.filter((t) => !seen.has(String(t._id)));
    const goneIds = gone.map((t) => t._id);
    const listings = gone.length ? await DealListing.find({ $or: [{ _id: { $in: goneIds } }, { dealId: { $in: goneIds } }] }).select("dealId from to").lean() : [];
    const span = new Map(); // first and last listed day of each product, across all its records
    for (const l of listings) {
      const id = String(l.dealId || l._id);
      const seenSpan = span.get(id);
      span.set(id, seenSpan ? { from: l.from < seenSpan.from ? l.from : seenSpan.from, to: l.to > seenSpan.to ? l.to : seenSpan.to } : { from: l.from, to: l.to });
    }
    // A product the admin only hid is not "removed": it comes back when shown again.
    const hiddenIds = gone.length ? new Set((await Deal.find({ _id: { $in: gone.map((t) => t._id) }, hidden: true }).select("_id").lean()).map((d) => String(d._id))) : new Set();
    for (const t of gone) {
      const l = span.get(String(t._id));
      items.push({ id: String(t._id), name: t.name || "(removed product)", imageUrl: null, shopId: String(t.shopId), removed: !hiddenIds.has(String(t._id)), hidden: hiddenIds.has(String(t._id)), from: l?.from || t.first || null, to: l?.to || t.last || null, ended: !hiddenIds.has(String(t._id)), oldPrice: null, newPrice: null, percent: null, ...scoreOf(t, liveDaysIn(keys, l?.from || t.first, l?.to || t.last)) });
    }
  }

  const { ranked, tooNew } = rankProducts(items, minLive);
  const groups = pickGroups(ranked);
  const shown = [...groups.top, ...groups.mid, ...groups.low];

  const [rows, shops] = await Promise.all([
    shown.length ? DealStat.find({ dealId: { $in: shown.map((p) => p.id) }, day: { $gte: start } }).select("dealId day likes shares").lean() : [],
    shown.length ? Shop.find({ _id: { $in: [...new Set(shown.map((p) => p.shopId))] } }).select("name dealsLocation.area").lean() : [],
  ]);
  const byDeal = new Map();
  for (const r of rows) (byDeal.get(String(r.dealId)) || byDeal.set(String(r.dealId), []).get(String(r.dealId))).push(r);
  const shopBy = new Map(shops.map((s) => [String(s._id), s]));
  for (const p of shown) {
    p.series = dailySeries(byDeal.get(p.id) || [], keys);
    const s = shopBy.get(p.shopId);
    p.shopName = s?.name || "(deleted shop)";
    p.area = s?.dealsLocation?.area || "";
  }
  const report = { keys, days, minLive, groups, tooNew, ranked: ranked.length, total: items.length };
  if (!full) return report;
  // For the download: every product, not only the few shown, each with its shop.
  const allShops = await Shop.find({ _id: { $in: [...new Set(items.map((p) => p.shopId))] } }).select("name dealsLocation.area").lean();
  const nameBy = new Map(allShops.map((s) => [String(s._id), s]));
  for (const p of items) {
    const s = nameBy.get(p.shopId);
    p.shopName = s?.name || "(deleted shop)";
    p.area = s?.dealsLocation?.area || "";
  }
  const rankedIds = new Set(ranked.map((p) => p.id));
  const group = new Map([...groups.top.map((p) => [p.id, "Most trending"]), ...groups.mid.map((p) => [p.id, "Medium"]), ...groups.low.map((p) => [p.id, "Least trending"])]);
  return { ...report, list: { ranked, unranked: items.filter((p) => !rankedIds.has(p.id)), groupOf: (id) => group.get(id) || "Ranked" } };
}

/** Every product for a download (not kept in the cache). */
export const trendingFull = ({ days = 30, minLive = 3, removed = true, now = new Date() } = {}) => loadTrending({ days, minLive, removed, now, full: true });

/** One product's day-by-day counts for a download, or null when nothing is known about it. */
export async function productHistory(id, { days = 30, now = new Date() } = {}) {
  await connectDB();
  const keys = windowKeys(istToday(now), days);
  const [deal, rows, listing] = await Promise.all([
    Deal.findById(id).select("name shopId createdAt endsAt hidden oldPrice newPrice percent").lean(),
    DealStat.find({ dealId: id, day: { $gte: keys[0] } }).select("day likes unlikes shares name shopId").lean(),
    DealListing.findById(id).select("from to shopId").lean(),
  ]);
  if (!deal && !rows.length && !listing) return null;
  const shopId = deal?.shopId || rows[0]?.shopId || listing?.shopId;
  const shop = shopId ? await Shop.findById(shopId).select("name dealsLocation.area").lean() : null;
  const byDay = new Map(rows.map((r) => [r.day, { likes: r.likes || 0, unlikes: r.unlikes || 0, shares: r.shares || 0 }]));
  const product = {
    name: deal?.name || rows.at(-1)?.name || "(removed product)",
    shopName: shop?.name || "(deleted shop)",
    area: shop?.dealsLocation?.area || "",
    status: deal ? (deal.hidden ? "Hidden by admin" : deal.endsAt < now ? "Ended" : "Live") : "Removed by owner",
    from: deal ? istToday(deal.createdAt) : listing?.from || "",
    to: deal ? istToday(deal.endsAt) : listing?.to || "",
    oldPrice: deal?.oldPrice ?? null,
    newPrice: deal?.newPrice ?? null,
    percent: deal?.percent ?? null,
  };
  return { keys, byDay, product };
}

/** The report, kept for 2 minutes per setting (it reads every product listed in the period, and the admin may open and re-open the page). */
export function trendingReport({ days = 30, minLive = 3, removed = true, now = new Date() } = {}) {
  return unstable_cache(() => loadTrending({ days, minLive, removed, now }), ["trending-v2", String(days), String(minLive), removed ? "1" : "0"], { revalidate: 120 })();
}
