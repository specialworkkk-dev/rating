// The admin's "Behaviour" page: the daily totals added up, beside how many products are live of each kind, and a table by
// shop area made from the taps and product opens that are already kept per shop.
import { areaRows } from "@/lib/areaCore";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { dealView, listable, liveCategoryCounts } from "@/lib/deals";
import { sumCounts } from "@/lib/insightsCore";
import { getOpts } from "@/lib/nearbyOpts";
import { addDaysKey } from "@/lib/stats";
import Deal from "@/models/Deal";
import DealReaction from "@/models/DealReaction";
import DealTap from "@/models/DealTap";
import NearbyDay from "@/models/NearbyDay";
import Shop from "@/models/Shop";

/** { counts, days (days with anything), live: { category: products live now } } for the last `days` days. */
export async function behaviourReport({ days }) {
  await connectDB();
  const from = addDaysKey(istToday(), -(days - 1));
  const [rows, live] = await Promise.all([NearbyDay.find({ _id: { $gte: from } }).lean(), liveCategoryCounts()]);
  return { counts: sumCounts(rows), days: rows.length, live };
}

/**
 * What customers did at the shops of each area in the last `days` days (rows of lib/areaCore.js). The area is the SHOP's, as
 * its owner typed it; nothing about where a customer is. These records are kept whether or not the products feed is on.
 */
export async function areaReport({ days }) {
  await connectDB();
  const from = addDaysKey(istToday(), -(days - 1));
  const taps = await DealTap.aggregate([{ $match: { day: { $gte: from }, kind: { $in: ["directions", "call"] } } }, { $group: { _id: { s: "$shopId", k: "$kind" }, n: { $sum: 1 } } }]);
  // Products are opened at shops that may have had no directions or call, and may have left the app since: ask for the opens first
  const opened = await DealReaction.aggregate([{ $match: { kind: "click", day: { $gte: from } } }, { $group: { _id: { s: "$shopId", d: "$dealId" }, n: { $sum: 1 } } }]);
  const [shops, selling, opts] = await Promise.all([
    Shop.find({ $or: [{ dealsLimit: { $gt: 0 } }, { _id: { $in: [...taps, ...opened].map((t) => t._id.s) } }] }).select("status trialEndsAt paidUntil dealsLimit dealsLocation dealsVegShop").lean(),
    Deal.distinct("shopId", { endsAt: { $gte: new Date() }, hidden: { $ne: true } }),
    getOpts(),
  ]);
  const live = new Set(selling.map(String)); // as in the app: a shop with no live product is not shown to customers
  const by = new Map(shops.map((s) => [String(s._id), { area: s.dealsLocation?.area || "", listed: listable(s) && live.has(String(s._id)), veg: s.dealsVegShop, opens: 0, directions: 0, calls: 0, cats: {} }]));
  for (const t of taps) {
    const shop = by.get(String(t._id.s));
    if (shop) shop[t._id.k === "call" ? "calls" : "directions"] += t.n;
  }
  const deals = await Deal.find({ _id: { $in: opened.map((o) => o._id.d) } }).select("name category endsAt createdAt").lean();
  const dealBy = new Map(deals.map((d) => [String(d._id), d]));
  for (const o of opened) {
    const shop = by.get(String(o._id.s));
    if (!shop) continue;
    shop.opens += o.n;
    const deal = dealBy.get(String(o._id.d));
    const category = deal && dealView(deal, shop.veg, { fold: !opts.newChips }).category; // the same kind that customers see
    if (category) shop.cats[category] = (shop.cats[category] || 0) + o.n;
  }
  return areaRows([...by.values()]);
}
