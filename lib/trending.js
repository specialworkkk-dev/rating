import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { groupNames } from "@/lib/productNameCore";
import { NO_AREA, regionsOf } from "@/lib/regionCore";
import { dailySeries, liveDaysIn, pickGroups, productLine, rankProducts, scoreOf, windowKeys, withScores } from "@/lib/trendingCore";
import Deal from "@/models/Deal";
import DealListing from "@/models/DealListing";
import DealStat from "@/models/DealStat";
import Shop from "@/models/Shop";

/** Everything known about each listing in the last `days` days, with its area and the product it counts as. */
async function loadItems({ days, removed, now }) {
  await connectDB();
  const today = istToday(now);
  const keys = windowKeys(today, days);
  const start = keys[0];
  const startAt = new Date(`${start}T00:00:00+05:30`);

  const [deals, totals] = await Promise.all([
    // Products listed at some point in the window (hidden ones can't be reacted to, so they're left out).
    Deal.find({ endsAt: { $gte: startAt }, hidden: { $ne: true } }).select("name imageUrl category shopId createdAt endsAt oldPrice newPrice percent").lean(),
    DealStat.aggregate([
      { $match: { day: { $gte: start } } },
      { $group: { _id: "$dealId", shopId: { $first: "$shopId" }, name: { $last: "$name" }, likes: { $sum: "$likes" }, unlikes: { $sum: "$unlikes" }, shares: { $sum: "$shares" }, directions: { $sum: "$directions" }, first: { $min: "$day" }, last: { $max: "$day" } } },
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
    items.push({ id, name: d.name, imageUrl: d.imageUrl || null, category: d.category || "", shopId: String(d.shopId), removed: false, from, to, ended: d.endsAt < now, oldPrice: d.oldPrice ?? null, newPrice: d.newPrice ?? null, percent: d.percent ?? null, ...scoreOf(t, liveDaysIn(keys, from, to)) });
  }
  if (removed) {
    const gone = totals.filter((t) => !seen.has(String(t._id)));
    const goneIds = gone.map((t) => t._id);
    const listings = gone.length ? await DealListing.find({ $or: [{ _id: { $in: goneIds } }, { dealId: { $in: goneIds } }] }).select("dealId from to category").lean() : [];
    const span = new Map(); // first and last listed day of each product, across all its records
    for (const l of listings) {
      const id = String(l.dealId || l._id);
      const seenSpan = span.get(id);
      const category = seenSpan?.category || l.category || "";
      span.set(id, seenSpan ? { category, from: l.from < seenSpan.from ? l.from : seenSpan.from, to: l.to > seenSpan.to ? l.to : seenSpan.to } : { category, from: l.from, to: l.to });
    }
    // A product the admin only hid is not "removed": it comes back when shown again.
    const hiddenIds = new Map(gone.length ? (await Deal.find({ _id: { $in: goneIds }, hidden: true }).select("category").lean()).map((d) => [String(d._id), d.category || ""]) : []);
    for (const t of gone) {
      const l = span.get(String(t._id));
      items.push({ id: String(t._id), name: t.name || "(removed product)", imageUrl: null, category: hiddenIds.get(String(t._id)) || l?.category || "", shopId: String(t.shopId), removed: !hiddenIds.has(String(t._id)), hidden: hiddenIds.has(String(t._id)), from: l?.from || t.first || null, to: l?.to || t.last || null, ended: !hiddenIds.has(String(t._id)), oldPrice: null, newPrice: null, percent: null, ...scoreOf(t, liveDaysIn(keys, l?.from || t.first, l?.to || t.last)) });
    }
  }

  const shops = await Shop.find({ _id: { $in: [...new Set(items.map((p) => p.shopId))] } }).select("name dealsLocation.area dealsLocation.lat dealsLocation.lng").lean();
  const shopBy = new Map(shops.map((s) => [String(s._id), s]));
  const regions = regionsOf(shops.map((s) => ({ id: String(s._id), area: s.dealsLocation?.area || "", lat: s.dealsLocation?.lat, lng: s.dealsLocation?.lng })));
  for (const p of items) {
    const s = shopBy.get(p.shopId);
    p.shopName = s?.name || "(deleted shop)";
    p.shopGone = !s;
    p.area = s?.dealsLocation?.area || "";
    p.region = regions.of.get(p.shopId) || { key: NO_AREA, label: "No area written" };
  }
  return { keys, start, items, regions: regions.list };
}

/** The daily counts of these listings together. Only those that have any are asked for. */
async function seriesOf(items, keys) {
  const ids = items.filter((p) => p.likes || p.shares || p.directions).map((p) => p.id);
  if (!ids.length) return [];
  return DealStat.find({ dealId: { $in: ids }, day: { $gte: keys[0] } }).select("dealId day likes unlikes shares directions").lean();
}

/**
 * The most, medium and least trending products over the last `days` days. What different shops call "Kashmiri apple", "apple 1 kg" and "સફરજન"
 * is one product (lib/productNameCore.js) with its likes, shares and map taps added up. `area`: only the shops of one area (a key of lib/regionCore.js), or "".
 * `removed`: also count products the owner has since removed (their counts are kept, their photo is not). `full`: every product and listing, for a download.
 */
async function loadTrending({ days, minLive, removed, area = "", now, full = false }) {
  const { keys, items: all, regions } = await loadItems({ days, removed, now });
  // Names are compared over all areas, so a product has the same name whichever area is looked at.
  const named = groupNames(all);
  const here = regions.find((r) => r.key === area) || null;
  const byKey = new Map();
  const lines = [];
  for (const g of named.values()) {
    const items = here ? g.items.filter((p) => p.region.key === here.key) : g.items;
    if (!items.length) continue;
    byKey.set(g.key, items);
    lines.push(productLine({ ...g, items }, keys));
  }
  const { ranked, tooNew } = rankProducts(withScores(lines), minLive);
  const groups = pickGroups(ranked);
  const shown = [...groups.top, ...groups.mid, ...groups.low];
  const rows = await seriesOf(shown.flatMap((g) => byKey.get(g.id)), keys);
  const of = new Map(shown.flatMap((g) => g.ids.map((id) => [id, g.id])));
  const byGroup = new Map();
  for (const r of rows) {
    const k = of.get(String(r.dealId));
    (byGroup.get(k) || byGroup.set(k, []).get(k)).push(r);
  }
  for (const g of shown) g.series = dailySeries(byGroup.get(g.id) || [], keys);
  const listings = [...byKey.values()].reduce((t, l) => t + l.length, 0);
  const report = { keys, days, minLive, groups, tooNew, ranked: ranked.length, total: lines.length, listings, regions, area: here };
  if (!full) {
    for (const g of shown) {
      delete g.ids; // (what the page doesn't show is not kept in the cache)
      g.names = g.names.slice(0, 8);
    }
    return report;
  }
  const level = new Map([...groups.top.map((p) => [p.id, "Most trending"]), ...groups.mid.map((p) => [p.id, "Medium"]), ...groups.low.map((p) => [p.id, "Least trending"])]);
  const rankedIds = new Set(ranked.map((p) => p.id));
  const ofItem = new Map();
  for (const [k, l] of byKey) for (const p of l) ofItem.set(p.id, k);
  const label = new Map(lines.map((g) => [g.id, g.name]));
  const items = [...byKey.values()].flat();
  const own = rankProducts(items, minLive).ranked;
  const ownIds = new Set(own.map((p) => p.id));
  return {
    ...report,
    list: { ranked, unranked: lines.filter((g) => !rankedIds.has(g.id)), groupOf: (id) => level.get(id) || "Ranked" },
    each: { ranked: own, unranked: items.filter((p) => !ownIds.has(p.id)), groupOf: (id) => level.get(ofItem.get(id)) || "Ranked", productOf: (id) => label.get(ofItem.get(id)) || "" },
    itemsOf: (key) => byKey.get(key) || null,
  };
}

/** Every product and listing for a download (not kept in the cache). */
export const trendingFull = ({ days = 30, minLive = 3, removed = true, area = "", now = new Date() } = {}) => loadTrending({ days, minLive, removed, area, now, full: true });

/** One product (all its listings together) day by day for a download, or null. */
export async function groupHistory(key, { days = 30, removed = true, area = "", now = new Date() } = {}) {
  const r = await trendingFull({ days, minLive: 1, removed, area, now });
  const items = r.itemsOf(key);
  if (!items) return null;
  const line = [...r.list.ranked, ...r.list.unranked].find((g) => g.id === key);
  const byDay = new Map();
  for (const d of await seriesOf(items.map((p) => ({ ...p, likes: p.likes || p.unlikes })), r.keys)) {
    const v = byDay.get(d.day) || byDay.set(d.day, { likes: 0, unlikes: 0, shares: 0, directions: 0 }).get(d.day);
    for (const k of ["likes", "unlikes", "shares", "directions"]) v[k] += d[k] || 0;
  }
  return { keys: r.keys, byDay, line, items, area: r.area };
}

/** One product's day-by-day counts for a download, or null when nothing is known about it. */
export async function productHistory(id, { days = 30, now = new Date() } = {}) {
  await connectDB();
  const keys = windowKeys(istToday(now), days);
  const [deal, rows, listing] = await Promise.all([
    Deal.findById(id).select("name shopId createdAt endsAt hidden oldPrice newPrice percent").lean(),
    DealStat.find({ dealId: id, day: { $gte: keys[0] } }).select("day likes unlikes shares directions name shopId").lean(),
    DealListing.findById(id).select("from to shopId").lean(),
  ]);
  if (!deal && !rows.length && !listing) return null;
  const shopId = deal?.shopId || rows[0]?.shopId || listing?.shopId;
  const shop = shopId ? await Shop.findById(shopId).select("name dealsLocation.area").lean() : null;
  const byDay = new Map(rows.map((r) => [r.day, { likes: r.likes || 0, unlikes: r.unlikes || 0, shares: r.shares || 0, directions: r.directions || 0 }]));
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
export function trendingReport({ days = 30, minLive = 3, removed = true, area = "", now = new Date() } = {}) {
  return unstable_cache(() => loadTrending({ days, minLive, removed, area, now }), ["trending-v3", String(days), String(minLive), removed ? "1" : "0", area], { revalidate: 120 })();
}
