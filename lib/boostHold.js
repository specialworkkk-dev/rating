// A paid boost (featured shop or banner) must have something to show on every one of its days: what customers can see of a shop, what stops the owner from
// taking the last product away, and keeping the products running when the boost starts. The rule itself is in lib/boostCore.js.
import { breaksHold, fmtDay } from "@/lib/boostCore";
import { followLastDay } from "@/lib/dealReactions";
import { billRun } from "@/lib/dealsBilling";
import { endOfIstDay, istToday } from "@/lib/dealsCore";
import Boost from "@/models/Boost";
import Deal from "@/models/Deal";
import Shop from "@/models/Shop";

/**
 * What customers can see of these shops right now, by the customer app's own rule (live, not hidden, the newest up to the shop's limit):
 * Map of shop id → [{ id, till }], till = the product's last day. `shops` = [{ _id, dealsLimit }].
 */
export async function shownProducts(shops) {
  const out = new Map(shops.map((s) => [String(s._id), []]));
  if (!shops.length) return out;
  const limit = new Map(shops.map((s) => [String(s._id), s.dealsLimit || 0]));
  const docs = await Deal.find({ shopId: { $in: shops.map((s) => s._id) }, endsAt: { $gte: new Date() }, hidden: { $ne: true } }).select("shopId endsAt createdAt").sort({ createdAt: -1 }).lean();
  for (const d of docs) {
    const k = String(d.shopId);
    if (out.get(k).length < limit.get(k)) out.get(k).push({ id: String(d._id), till: istToday(d.endsAt) });
  }
  return out;
}

const onShow = async (shopId) =>
  (await Deal.find({ shopId, endsAt: { $gte: new Date() }, hidden: { $ne: true } }).select("endsAt createdAt").sort({ createdAt: -1 }).lean()).map((d) => ({ id: String(d._id), till: istToday(d.endsAt) }));

/** The last day of the shop's paid boosts (featured shop or banner) that are not over, or null. */
export async function holdTill(shopId) {
  const b = await Boost.findOne({ shopId, status: "paid", endsOn: { $gte: istToday() } }).sort({ endsOn: -1 }).select("endsOn").lean();
  return b?.endsOn || null;
}

/** Would `change(products)` leave a boosted shop with nothing to show? The day it must keep a product till, or null when the change is fine. */
export async function heldBy(shopId, change) {
  const till = await holdTill(shopId);
  if (!till) return null;
  const [shop, all] = await Promise.all([Shop.findById(shopId).select("dealsLimit").lean(), onShow(shopId)]);
  const seen = (list) => list.slice(0, shop?.dealsLimit || 0);
  return breaksHold(seen(all), seen(change(all)), till, istToday()) ? till : null;
}

/** The same, asked after the change: two changes at the same instant could each have seen the other's product still there. `was` = { id, till }. */
export async function heldAfter(shopId, was) {
  const till = await holdTill(shopId);
  if (!till) return null;
  const [shop, now] = await Promise.all([Shop.findById(shopId).select("dealsLimit").lean(), onShow(shopId)]);
  const seen = (list) => list.slice(0, shop?.dealsLimit || 0);
  return breaksHold(seen([was, ...now.filter((p) => p.id !== was.id)]), seen(now), till, istToday()) ? till : null;
}

/** What the owner is answered when a change is refused (the screen says it in their language, by the code). */
export const holdReply = (till) =>
  Response.json({ error: `Your boost runs till ${fmtDay(till)}, so keep at least one product till then. To stop the boost, please contact us.`, code: "boost_hold", till }, { status: 409 });

/**
 * A featured boost is starting: every product customers can see that would end before it does is kept till its last day, at the same price
 * (billed like any longer run; a shop on a flat monthly fee pays nothing per product).
 */
export async function keepThroughBoost(shop, till, price) {
  const now = new Date();
  const endsAt = endOfIstDay(till);
  const docs = await Deal.find({ shopId: shop._id, endsAt: { $gte: now }, hidden: { $ne: true } }).sort({ createdAt: -1 }).limit(shop.dealsLimit).lean();
  for (const d of docs) {
    if (d.endsAt >= endsAt) continue;
    const purgeAt = new Date(endsAt.getTime() + 30 * 86400e3);
    await Deal.updateOne({ _id: d._id }, { $set: { endsAt, purgeAt } });
    try {
      await billRun({ dealId: d._id, shopId: shop._id, name: d.name, live: true, price, endsOn: till, now });
    } catch (e) {
      await Deal.updateOne({ _id: d._id }, { $set: { endsAt: d.endsAt, purgeAt: d.purgeAt } }); // never show days that aren't on the bill
      throw e;
    }
    await followLastDay(d._id, endsAt, purgeAt);
  }
}
