import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { kindSeries, shopTotals, sum, topShops } from "@/lib/goingCore";
import { vapidStatus } from "@/lib/offers";
import { windowKeys } from "@/lib/trendingCore";
import AppSetting from "@/models/AppSetting";
import DealTap from "@/models/DealTap";
import NearbyPush from "@/models/NearbyPush";
import Shop from "@/models/Shop";

/**
 * Customers going to shops over the last `days` days: city-wide directions / calls / opens per day, and the shops with the most directions,
 * each with its own daily directions. Two grouped queries, then one small query for the few shops shown.
 */
export async function goingReport({ days = 30, now = new Date() } = {}) {
  await connectDB();
  const keys = windowKeys(istToday(now), days);
  const start = keys[0];
  const [daily, perShop, subscribers, withTopics, runDoc] = await Promise.all([
    DealTap.aggregate([{ $match: { day: { $gte: start } } }, { $group: { _id: { day: "$day", kind: "$kind" }, n: { $sum: 1 } } }]),
    DealTap.aggregate([{ $match: { day: { $gte: start } } }, { $group: { _id: { s: "$shopId", kind: "$kind" }, n: { $sum: 1 } } }]),
    NearbyPush.estimatedDocumentCount(),
    NearbyPush.countDocuments({ "topics.0": { $exists: true } }),
    AppSetting.findById("nearbypush").select("pushRuns").lean(),
  ]);
  const rows = daily.map((r) => ({ day: r._id.day, kind: r._id.kind, n: r.n }));
  const series = { directions: kindSeries(rows, keys, "directions"), call: kindSeries(rows, keys, "call"), open: kindSeries(rows, keys, "open") };
  const totals = { directions: sum(series.directions), call: sum(series.call), open: sum(series.open) };

  const top = topShops(shopTotals(perShop.map((r) => ({ shopId: r._id.s, kind: r._id.kind, n: r.n }))));
  const ids = top.map((t) => t.shopId);
  const [dayRows, shops] = await Promise.all([
    ids.length ? DealTap.aggregate([{ $match: { day: { $gte: start }, kind: "directions", shopId: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) } } }, { $group: { _id: { s: "$shopId", day: "$day" }, n: { $sum: 1 } } }]) : [],
    ids.length ? Shop.find({ _id: { $in: ids } }).select("name dealsLocation.area").lean() : [],
  ]);
  const shopBy = new Map(shops.map((s) => [String(s._id), s]));
  const shown = top.map((t) => {
    const mine = dayRows.filter((r) => String(r._id.s) === t.shopId).map((r) => ({ day: r._id.day, kind: "directions", n: r.n }));
    const s = shopBy.get(t.shopId);
    return { ...t, name: s?.name || "(deleted shop)", area: s?.dealsLocation?.area || "", deleted: !s, series: kindSeries(mine, keys, "directions") };
  });
  const runs = Object.fromEntries(Object.entries(runDoc?.pushRuns || {}).map(([k, v]) => [k, { at: v?.at ? new Date(v.at).toISOString() : null, sent: v?.sent || 0, candidates: v?.candidates || 0 }]));
  return { keys, days, series, totals, shops: shown, subscribers, withTopics, push: { keys: vapidStatus().status, runs } };
}
