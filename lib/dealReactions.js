import { createHmac } from "node:crypto";
import mongoose from "mongoose";
import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { bulkUpsert } from "@/lib/bulk";
import { istToday } from "@/lib/dealsCore";
import { reactionId, REACT_KINDS, tally } from "@/lib/dealReactionsCore";
import Deal from "@/models/Deal";
import { statDay, statId, statPurgeAt, STAT_FIELD } from "@/lib/dealStatsCore";
import DealReaction from "@/models/DealReaction";
import DealStat from "@/models/DealStat";

const whoHash = (v) => createHmac("sha256", process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || "dev-secret").update(`react:${v}`).digest("base64url").slice(0, 22);

/** Add one to today's count of these products (plain numbers, no person). A failure here must never stop the customer's like or share. */
async function bumpStats(deals, kind) {
  const field = STAT_FIELD[kind];
  if (!field || !deals.length) return;
  const day = statDay();
  try {
    await bulkUpsert(
      DealStat,
      deals.map((d) => ({
        updateOne: {
          filter: { _id: statId(d._id, day) },
          update: { $inc: { [field]: 1 }, $setOnInsert: { dealId: d._id, shopId: d.shopId, day, name: String(d.name || "").slice(0, 60), purgeAt: statPurgeAt() } },
          upsert: true,
        },
      }))
    );
  } catch {
    /* the count is lost, the like is not */
  }
}

/** Take back one like. Returns true when there was one. */
async function unlike(dealId, w) {
  const r = await DealReaction.deleteOne({ _id: reactionId(dealId, "unlike", null, w) });
  if (!r.deletedCount) return false;
  const gone = await Deal.findById(dealId).select("shopId name").lean(); // a removed product has no row to add to
  if (gone) await bumpStats([gone], "unlike");
  return true;
}

/**
 * Count what one customer did with products: [{ id, kind }], kind: like | unlike | share | click. `who` is the app's random id (or, failing
 * that, the network). Returns how many were counted or un-counted. An unknown, ended or hidden product is skipped, never an error.
 */
export async function recordReactions(list, who) {
  const ok = who ? list.filter((r) => REACT_KINDS.includes(r.kind) && mongoose.isValidObjectId(r.id)) : [];
  if (!ok.length) return 0;
  await connectDB();
  const w = whoHash(who);
  let n = 0;
  const adds = ok.filter((r) => r.kind !== "unlike");
  if (adds.length) {
    const deals = await Deal.find({ _id: { $in: adds.map((r) => r.id) } }).select("shopId name endsAt hidden purgeAt").lean();
    const now = new Date();
    const live = new Map(deals.filter((d) => !d.hidden && d.endsAt >= now).map((d) => [String(d._id), d]));
    const today = istToday();
    const rows = adds.map((r) => ({ kind: r.kind, deal: live.get(String(r.id).toLowerCase()) })).filter((r) => r.deal);
    const added = await bulkUpsert(
      DealReaction,
      rows.map(({ kind, deal }) => ({
        updateOne: {
          filter: { _id: reactionId(deal._id, kind, today, w) },
          update: { $setOnInsert: { dealId: deal._id, shopId: deal.shopId, kind, ...(kind === "like" ? {} : { day: today }), createdAt: now, purgeAt: deal.purgeAt || new Date(deal.endsAt.getTime() + 30 * 86400e3) } },
          upsert: true,
        },
      }))
    );
    n += added.size;
    const fresh = rows.filter((_, i) => added.has(i));
    for (const kind of Object.keys(STAT_FIELD)) await bumpStats(fresh.filter((r) => r.kind === kind).map((r) => r.deal), kind);
  }
  for (const r of ok) if (r.kind === "unlike" && (await unlike(r.id, w))) n++;
  return n;
}

/** { [dealId]: { likes, shares, clicks } } for the given products (the owner's list). */
export async function reactionCounts(dealIds) {
  if (!dealIds.length) return {};
  await connectDB();
  const ids = dealIds.map((id) => new mongoose.Types.ObjectId(String(id)));
  const rows = await DealReaction.aggregate([{ $match: { dealId: { $in: ids } } }, { $group: { _id: { d: "$dealId", k: "$kind" }, n: { $sum: 1 } } }]);
  return tally(dealIds, rows);
}

/**
 * Every reaction row of one shop, grouped per product and kind. The owner's page asks for this at the same time as the product list
 * (instead of after it), then turns it into per-product counts with tally().
 */
export async function reactionRowsOfShop(shopId) {
  await connectDB();
  return DealReaction.aggregate([{ $match: { shopId: new mongoose.Types.ObjectId(String(shopId)) } }, { $group: { _id: { d: "$dealId", k: "$kind" }, n: { $sum: 1 } } }]);
}

/** Delete every like, share and click of one product (the owner removed it, or changed it). */
export async function deleteProductReactions(dealId) {
  await connectDB();
  await DealReaction.deleteMany({ dealId });
}

/** The admin's total per shop: { [shopId]: { likes, shares, clicks } }. Kept 5 minutes (it counts every record). */
export const shopReactionTotals = unstable_cache(
  async () => {
    await connectDB();
    const rows = await DealReaction.aggregate([{ $group: { _id: { s: "$shopId", k: "$kind" }, n: { $sum: 1 } } }]);
    const out = {};
    const field = { like: "likes", share: "shares", click: "clicks" };
    for (const r of rows) if (field[r._id.k]) (out[String(r._id.s)] ||= { likes: 0, shares: 0, clicks: 0 })[field[r._id.k]] = r.n;
    return out;
  },
  ["deal-reaction-totals-v1"],
  { revalidate: 300 }
);
