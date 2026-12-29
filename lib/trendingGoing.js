import { unstable_cache } from "next/cache";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { kindSeries, shopTotals, sum, topShops } from "@/lib/goingCore";
import { CARRY_ON_MS } from "@/lib/nearbyPushCore";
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
async function loadGoing({ days, now }) {
  await connectDB();
  const keys = windowKeys(istToday(now), days);
  const start = keys[0];
  const [daily, perShop, subscribers, withTopics] = await Promise.all([
    DealTap.aggregate([{ $match: { day: { $gte: start } } }, { $group: { _id: { day: "$day", kind: "$kind" }, n: { $sum: 1 } } }]),
    DealTap.aggregate([{ $match: { day: { $gte: start } } }, { $group: { _id: { s: "$shopId", kind: "$kind" }, n: { $sum: 1 } } }]),
    NearbyPush.estimatedDocumentCount(),
    NearbyPush.countDocuments({ "topics.0": { $exists: true } }),
  ]);
  const rows = daily.map((r) => ({ day: r._id.day, kind: r._id.kind, n: r.n }));
  const series = { directions: kindSeries(rows, keys, "directions"), call: kindSeries(rows, keys, "call"), open: kindSeries(rows, keys, "open"), arrived: kindSeries(rows, keys, "arrived") };
  const totals = { directions: sum(series.directions), call: sum(series.call), open: sum(series.open), arrived: sum(series.arrived) };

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
  return { keys, days, series, totals, shops: shown, subscribers, withTopics };
}

/** The report, kept for 5 minutes per period (it counts every tap of the period). */
export async function goingReport({ days = 30, now = new Date() } = {}) {
  const [report, push] = await Promise.all([unstable_cache(() => loadGoing({ days, now }), ["going-v2", String(days)], { revalidate: 300 })(), pushStatus()]);
  return { ...report, push };
}

/** Are the notification keys set, and when did each job last run? Always fresh (so the admin sees at once that the scheduler works). */
async function pushStatus() {
  await connectDB();
  const doc = await AppSetting.findById("nearbypush").select("pushRuns").lean();
  const runs = Object.fromEntries(Object.entries(doc?.pushRuns || {}).map(([k, v]) => [k, { at: v?.at ? new Date(v.at).toISOString() : null, sent: v?.sent || 0, candidates: v?.candidates || 0, status: v?.status || "ok", reason: v?.reason || "", why: v?.why || null, capped: v?.capped || 0, failed: v?.failed || 0, removed: v?.removed || 0, remaining: v?.remaining || 0, carryOn: Boolean(v?.remaining && v?.startedAt && Date.now() - new Date(v.startedAt) < CARRY_ON_MS) }]));
  return { keys: vapidStatus().status, runs };
}

/** For the download: the daily numbers, and every shop that had any taps (not only the top few), for the last `days` days. Not kept in the cache. */
export async function goingExport({ days = 30, now = new Date() } = {}) {
  await connectDB();
  const keys = windowKeys(istToday(now), days);
  const start = keys[0];
  const [daily, perShop] = await Promise.all([
    DealTap.aggregate([{ $match: { day: { $gte: start } } }, { $group: { _id: { day: "$day", kind: "$kind" }, n: { $sum: 1 } } }]),
    DealTap.aggregate([{ $match: { day: { $gte: start } } }, { $group: { _id: { s: "$shopId", kind: "$kind" }, n: { $sum: 1 } } }]),
  ]);
  const rows = daily.map((r) => ({ day: r._id.day, kind: r._id.kind, n: r.n }));
  const series = { directions: kindSeries(rows, keys, "directions"), call: kindSeries(rows, keys, "call"), open: kindSeries(rows, keys, "open"), arrived: kindSeries(rows, keys, "arrived") };
  const totals = shopTotals(perShop.map((r) => ({ shopId: r._id.s, kind: r._id.kind, n: r.n })));
  const shops = await Shop.find({ _id: { $in: totals.map((t) => t.shopId) } }).select("name dealsLocation.area").lean();
  const by = new Map(shops.map((s) => [String(s._id), s]));
  const list = totals
    .map((t) => ({ ...t, name: by.get(t.shopId)?.name || "(deleted shop)", area: by.get(t.shopId)?.dealsLocation?.area || "" }))
    .sort((a, b) => b.directions - a.directions || b.call - a.call || b.open - a.open || a.name.localeCompare(b.name));
  return { keys, series, shops: list };
}
