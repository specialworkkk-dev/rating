import { createHmac } from "node:crypto";
import mongoose from "mongoose";
import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { reactionId, REACT_KINDS, tally } from "@/lib/dealReactionsCore";
import Deal from "@/models/Deal";
import { statDay, statId, statPurgeAt, STAT_FIELD } from "@/lib/dealStatsCore";
import DealReaction from "@/models/DealReaction";
import DealStat from "@/models/DealStat";

const whoHash = (v) => createHmac("sha256", process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || "dev-secret").update(`react:${v}`).digest("base64url").slice(0, 22);

/** Add one to today's count of a product (plain numbers, no person). A failure here must never stop the customer's like or share. */
async function bumpStat(deal, kind) {
  const field = STAT_FIELD[kind];
  if (!field) return;
  const day = statDay();
  const _id = statId(deal._id, day);
  const write = () => DealStat.updateOne({ _id }, { $inc: { [field]: 1 }, $setOnInsert: { dealId: deal._id, shopId: deal.shopId, day, name: String(deal.name || "").slice(0, 60), purgeAt: statPurgeAt() } }, { upsert: true });
  try {
    await write().catch((e) => {
      if (e?.code !== 11000) throw e; // two reactions at the same instant created the row: add to it
      return write();
    });
  } catch {
    /* the count is lost, the like is not */
  }
}

/**
 * Count one customer reaction to one product. kind: like | unlike | share | click. `who` is the app's random id (or, failing that, the network).
 * Returns true when something was counted or un-counted. Never throws for an unknown, ended or hidden product: it just returns false.
 */
export async function recordReaction({ dealId, kind, who }) {
  if (!REACT_KINDS.includes(kind) || !mongoose.isValidObjectId(dealId) || !who) return false;
  await connectDB();
  const w = whoHash(who);
  if (kind === "unlike") {
    const r = await DealReaction.deleteOne({ _id: reactionId(dealId, "unlike", null, w) });
    if (r.deletedCount > 0) {
      const gone = await Deal.findById(dealId).select("shopId name").lean(); // a removed product has no row to add to
      if (gone) await bumpStat(gone, "unlike");
    }
    return r.deletedCount > 0;
  }
  const deal = await Deal.findById(dealId).select("shopId name endsAt hidden purgeAt").lean();
  if (!deal || deal.hidden || deal.endsAt < new Date()) return false;
  const _id = reactionId(dealId, kind, istToday(), w);
  const day = kind === "like" ? undefined : istToday();
  const res = await DealReaction.updateOne(
    { _id },
    { $setOnInsert: { dealId: deal._id, shopId: deal.shopId, kind, ...(day ? { day } : {}), createdAt: new Date(), purgeAt: deal.purgeAt || new Date(deal.endsAt.getTime() + 30 * 86400e3) } },
    { upsert: true }
  ).catch((e) => {
    if (e?.code !== 11000) throw e; // two taps at the same instant: already counted
    return { upsertedCount: 0 };
  });
  if (res.upsertedCount > 0) await bumpStat(deal, kind);
  return res.upsertedCount > 0;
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
