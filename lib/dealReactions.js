import { createHmac } from "node:crypto";
import mongoose from "mongoose";
import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { addOnce, bulkUpsert } from "@/lib/bulk";
import { istToday } from "@/lib/dealsCore";
import { reactionId, REACT_KINDS, tally } from "@/lib/dealReactionsCore";
import Deal from "@/models/Deal";
import { statDay, statId, statPurgeAt, STAT_FIELD } from "@/lib/dealStatsCore";
import DealReaction from "@/models/DealReaction";
import DealStat from "@/models/DealStat";
import NearbyRemind from "@/models/NearbyRemind";
import RateLimit from "@/models/RateLimit";
import { reminderTime } from "@/lib/nearbyPushCore";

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
 * Count what one customer did with products: [{ id, kind }], kind: like | unlike | share | click | directions. `who` is the app's random id (or, failing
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

const TAKEN_BACK = (id) => `unlike:${id}`;

/**
 * A like was taken back directly while the likes queue is on (Redis didn't answer). The like itself may still be waiting there: remember that it was
 * taken back, so that saving the queue later doesn't bring it back.
 */
export async function rememberUnlikes(ids, who) {
  await connectDB();
  const until = new Date();
  const expiresAt = new Date(until.getTime() + 2 * 86400e3);
  await bulkUpsert(RateLimit, ids.map((id) => ({ updateOne: { filter: { _id: TAKEN_BACK(reactionId(String(id).toLowerCase(), "unlike", null, whoHash(who))) }, update: { $set: { until, expiresAt } }, upsert: true } })));
}

/**
 * The same for many customers at once (a group of waiting counts): [{ id, kind, who, at }] in the order they happened. `batch` names the group: saving
 * it again after a stop halfway changes nothing twice (the day's numbers go in first, once per group; the records follow).
 */
export async function saveReactions(list, batch) {
  const ok = list.filter((r) => REACT_KINDS.includes(r.kind) && mongoose.isValidObjectId(r.id));
  if (!ok.length) return 0;
  await connectDB();
  const deals = new Map((await Deal.find({ _id: { $in: [...new Set(ok.map((r) => r.id))] } }).select("shopId name endsAt hidden purgeAt").lean()).map((d) => [String(d._id), d]));
  const rows = ok.map((r) => {
    const day = istToday(new Date(r.at));
    return { ...r, day, deal: deals.get(String(r.id).toLowerCase()), _id: reactionId(String(r.id).toLowerCase(), r.kind, day, whoHash(r.who)) };
  });
  const ids = [...new Set(rows.map((r) => r._id))];
  const [there, taken] = await Promise.all([DealReaction.find({ _id: { $in: ids } }).select("createdAt").lean(), RateLimit.find({ _id: { $in: ids.map(TAKEN_BACK) } }).select("until").lean()]);
  const before = new Set(there.map((r) => r._id));
  const since = new Map(there.map((r) => [r._id, r.createdAt?.getTime() || 0]));
  const takenAt = new Map(taken.map((r) => [r._id, r.until?.getTime() || 0]));
  const now = new Map([...before].map((id) => [id, null])); // the records there are after each step: id -> the new record (null: it was there)
  const stats = new Map();
  let n = 0;
  for (const { _id, kind, day, deal, at } of rows) {
    if (kind === "unlike") {
      if (now.get(_id) === null && since.get(_id) > at) continue; // liked again since then, directly: that one stays
      if (!now.delete(_id)) continue;
    } else {
      if (kind === "like" && takenAt.get(TAKEN_BACK(_id)) >= at) continue; // taken back since then, directly
      if (now.has(_id) || !deal || deal.hidden || deal.endsAt.getTime() < at) continue;
      now.set(_id, { dealId: deal._id, shopId: deal.shopId, kind, ...(kind === "like" ? {} : { day }), createdAt: new Date(at), purgeAt: deal.purgeAt || new Date(deal.endsAt.getTime() + 30 * 86400e3) });
    }
    n += 1;
    const field = STAT_FIELD[kind];
    if (!field || !deal) continue;
    const id = statId(deal._id, day);
    if (!stats.has(id)) stats.set(id, { id, inc: {}, first: { dealId: deal._id, shopId: deal.shopId, day, name: String(deal.name || "").slice(0, 60), purgeAt: statPurgeAt() } });
    const { inc } = stats.get(id);
    inc[field] = (inc[field] || 0) + 1;
  }
  await addOnce(DealStat, [...stats.values()], batch);
  const gone = [...before].filter((id) => !now.has(id));
  const made = [...now].filter(([id, doc]) => doc && !before.has(id));
  await bulkUpsert(DealReaction, made.map(([_id, doc]) => ({ updateOne: { filter: { _id }, update: { $setOnInsert: doc }, upsert: true } })));
  if (gone.length) await DealReaction.deleteMany({ _id: { $in: gone } });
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

const remindPurge = (endsAt) => new Date(new Date(endsAt).getTime() + 3 * 86400e3);

/**
 * A product's last day moved: its likes, shares and clicks, and the customers' "Remind me", stay as long as it does.
 * Never stops the change itself; what fails here is put right by keepReactions in the night.
 */
export async function followLastDay(dealId, endsAt, purgeAt) {
  const at = reminderTime(endsAt); // null: too late for one, the reminder job drops it
  await Promise.all([
    DealReaction.updateMany({ dealId }, { $set: { purgeAt } }),
    NearbyRemind.updateMany({ dealId }, { $set: { purgeAt: remindPurge(endsAt) } }),
    at && NearbyRemind.updateMany({ dealId, sentAt: { $exists: false } }, { $set: { notifyAt: at } }),
  ]).catch((err) => console.error("[deals] likes or reminders could not follow the last day:", err?.message));
}

/**
 * Every night: records about to delete themselves although their product stays longer (a like given at the same moment as the change, or one
 * from before this was done) get the product's own date. Only the ones due in the next days are looked at.
 */
export async function keepReactions({ days = 3, budgetMs = 5_000 } = {}) {
  await connectDB();
  const stop = Date.now() + budgetMs;
  const soon = { purgeAt: { $lt: new Date(Date.now() + days * 86400e3) } };
  const out = { products: 0, records: 0 };
  for (const [Model, dateOf] of [[DealReaction, (d) => d.purgeAt || new Date(d.endsAt.getTime() + 30 * 86400e3)], [NearbyRemind, (d) => remindPurge(d.endsAt)]]) {
    const ids = (await Model.aggregate([{ $match: soon }, { $group: { _id: "$dealId" } }])).map((r) => r._id);
    for (let i = 0; i < ids.length && Date.now() < stop; i += 1000) {
      const deals = await Deal.find({ _id: { $in: ids.slice(i, i + 1000) } }).select("endsAt purgeAt").lean();
      const late = deals.filter((d) => dateOf(d) > soon.purgeAt.$lt);
      if (!late.length) continue;
      const r = await Model.bulkWrite(late.map((d) => ({ updateMany: { filter: { dealId: d._id, ...soon }, update: { $set: { purgeAt: dateOf(d) } } } })), { ordered: false });
      out.products += late.length;
      out.records += r.modifiedCount;
    }
  }
  return out;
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
