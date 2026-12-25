// Bring database indexes in line with the models (safe to run repeatedly).
// Usage: npm run migrate                       (local .env.local database)
//        MONGODB_URI="mongodb+srv://..." npm run migrate   (any other database)
import mongoose from "mongoose";
import Feedback from "../models/Feedback.js";
import RateLimit from "../models/RateLimit.js";
import Rating from "../models/Rating.js";
import Scan from "../models/Scan.js";
import Shop from "../models/Shop.js";
import ShopTotals from "../models/ShopTotals.js";
import { recomputeDays, recomputeMonths, recomputeTotals } from "../lib/totals.js";
import ShopDay from "../models/ShopDay.js";
import DirectTap from "../models/DirectTap.js";
import ShopMonth from "../models/ShopMonth.js";
import User from "../models/User.js";
import Deal from "../models/Deal.js";
import DealListing from "../models/DealListing.js";
import DealsAccess from "../models/DealsAccess.js";
import DealTap from "../models/DealTap.js";
import DealReaction from "../models/DealReaction.js";
import DealStat from "../models/DealStat.js";
import NearbyPush from "../models/NearbyPush.js";
import NearbyRemind from "../models/NearbyRemind.js";

await mongoose.connect(process.env.MONGODB_URI);
const host = mongoose.connection.host;
console.log(`Migrating ${mongoose.connection.name} on ${host}`);

for (const model of [User, Shop, Rating, Feedback, Scan, RateLimit, ShopTotals, ShopMonth, ShopDay, DirectTap, Deal, DealTap, DealsAccess, DealListing, DealStat, NearbyPush, NearbyRemind]) {
  // syncIndexes creates missing indexes and drops ones the model no longer
  // defines, e.g. the old "one feedback per rating" unique index.
  const dropped = await model.syncIndexes();
  const names = (await model.listIndexes()).map((i) => i.name).join(", ");
  console.log(`  ${model.modelName.padEnd(9)} dropped: [${dropped.join(", ")}]  now: ${names}`);
}

// Daily like/share counts for the admin's Trending page: fill the days that have no row yet from the per-person records that exist now.
// Safe to repeat (a day that already has a row is left as it is). Un-likes made before this existed can't be known.
{
  const day = { $cond: [{ $eq: ["$kind", "like"] }, { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "+05:30" } }, "$day"] };
  const groups = await DealReaction.aggregate([
    { $match: { kind: { $in: ["like", "share"] } } },
    { $group: { _id: { d: "$dealId", s: "$shopId", k: "$kind", day }, n: { $sum: 1 } } },
  ]);
  const rows = new Map();
  for (const g of groups) {
    if (!g._id.day) continue;
    const id = `${g._id.d}:${g._id.day}`;
    const r = rows.get(id) || { _id: id, dealId: g._id.d, shopId: g._id.s, day: g._id.day, likes: 0, unlikes: 0, shares: 0 };
    r[g._id.k === "like" ? "likes" : "shares"] += g.n;
    rows.set(id, r);
  }
  const names = new Map((await Deal.find({ _id: { $in: [...new Set([...rows.values()].map((r) => String(r.dealId)))] } }).select("name").lean()).map((d) => [String(d._id), d.name]));
  const all = [...rows.values()];
  let added = 0;
  for (let i = 0; i < all.length; i += 500) {
    const res = await DealStat.bulkWrite(
      all.slice(i, i + 500).map((r) => ({ updateOne: { filter: { _id: r._id }, update: { $setOnInsert: { ...r, name: names.get(String(r.dealId)) || "", purgeAt: new Date(Date.now() + 400 * 86400e3) } }, upsert: true } })),
      { ordered: false }
    );
    added += res.upsertedCount;
  }
  console.log(`  Trending  daily like/share counts: ${added} new days filled in from ${all.length} found`);
}

const recount = process.argv.includes("--recount");
if (!recount) {
  console.log("  Totals    left as they are. (To rebuild every shop's figures from the raw ratings and scans, run: npm run migrate:recount)");
  await mongoose.disconnect();
  console.log("Done.");
  process.exit(0);
}

// Recompute every shop's running all-time totals exactly from the raw data.
const shops = await Shop.find().select("_id").lean();
const t0 = Date.now();
for (const s of shops) {
  // Days before months: the monthly counts are added up from the days.
  await recomputeTotals(s._id);
  await recomputeDays(s._id);
  await recomputeMonths(s._id);
}
console.log(`  Totals    recomputed (all-time, monthly, daily) for ${shops.length} shops in ${Date.now() - t0} ms`);

await mongoose.disconnect();
console.log("Done.");
