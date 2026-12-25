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
async function loadTrending({ days, minLive, removed, now }) {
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
    items.push({ id, name: d.name, imageUrl: d.imageUrl || null, shopId: String(d.shopId), removed: false, ended: d.endsAt < now, oldPrice: d.oldPrice ?? null, newPrice: d.newPrice ?? null, percent: d.percent ?? null, ...scoreOf(t, liveDaysIn(keys, from, to)) });
  }
  if (removed) {
    const gone = totals.filter((t) => !seen.has(String(t._id)));
    const listings = gone.length ? await DealListing.find({ _id: { $in: gone.map((t) => t._id) } }).select("from to").lean() : [];
    const span = new Map(listings.map((l) => [String(l._id), l]));
    for (const t of gone) {
      const l = span.get(String(t._id));
      items.push({ id: String(t._id), name: t.name || "(removed product)", imageUrl: null, shopId: String(t.shopId), removed: true, ended: true, oldPrice: null, newPrice: null, percent: null, ...scoreOf(t, liveDaysIn(keys, l?.from || t.first, l?.to || t.last)) });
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
  return { keys, days, minLive, groups, tooNew, ranked: ranked.length, total: items.length };
}

/** The report, kept for 2 minutes per setting (it reads every product listed in the period, and the admin may open and re-open the page). */
export function trendingReport({ days = 30, minLive = 3, removed = true, now = new Date() } = {}) {
  return unstable_cache(() => loadTrending({ days, minLive, removed, now }), ["trending-v1", String(days), String(minLive), removed ? "1" : "0"], { revalidate: 120 })();
}
