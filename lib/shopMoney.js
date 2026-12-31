// What is still open between us and one shop, shown to the admin before the shop is deleted.
import { refundFor } from "@/lib/boostCore";
import { unseenTimes } from "@/lib/boostLost";
import { connectDB } from "@/lib/db";
import { billingWindow, listingsIn, offsOf } from "@/lib/dealsBilling";
import { addMonths, dueState, summarize } from "@/lib/dealsBillingCore";
import { istToday } from "@/lib/dealsCore";
import { moneyOf, stoppedOn } from "@/lib/feeCore";
import Boost from "@/models/Boost";
import Shop from "@/models/Shop";

/** The shop's paid boosts, each with `over` (its last day has passed) and `back`: what goes back to the shop if it stops today. */
async function paidBoosts(shopId, today) {
  await connectDB();
  const docs = await Boost.find({ shopId, status: "paid" }).sort({ startsOn: 1 }).lean();
  const unseen = await unseenTimes(docs);
  return docs.map((b) => ({ ...b, over: b.endsOn < today, back: refundFor(b, today, unseen.get(String(b._id))) }));
}

/** Those that are not over. */
export const openBoosts = async (shopId, today = istToday()) => (await paidBoosts(shopId, today)).filter((b) => !b.over);

/**
 * { boosts: [{ id, type, startsOn, endsOn, price, back }] (not over), missed: [the same, for ones that are over but were not shown on some days],
 *   refund (rupees in all for `boosts`), fee: { amount, due, days, state } | null, bills: [{ month, paise }] }.
 * `bills`: the last six months with an amount (this month so far), for a shop that pays per product. The app doesn't know which months were paid.
 */
export async function closingMoney(shopId, now = new Date()) {
  await connectDB();
  const shop = await Shop.findById(shopId).select("dealsFee dealsDue dealsLastPay dealsStop status pausedAt updatedAt").lean();
  if (!shop) return null;
  const today = istToday(now);
  const all = (await paidBoosts(shop._id, today)).map((b) => ({ over: b.over, id: String(b._id), type: b.type, startsOn: b.startsOn, endsOn: b.endsOn, price: b.price, back: b.back }));
  const boosts = all.filter((b) => !b.over);
  const missed = all.filter((b) => b.over && b.back.lostAmount > 0);
  const fee = shop.dealsFee > 0 ? { amount: shop.dealsFee, due: shop.dealsDue || null, ...(dueState(shop.dealsDue, stoppedOn(shop) || today) || {}), stopped: stoppedOn(shop), money: moneyOf(shop, today) } : null;
  let bills = [];
  if (!fee) {
    const month = today.slice(0, 7); // (a shop is mostly deleted some 75 days after it stopped, so its last bill is months old)
    const months = [0, -1, -2, -3, -4, -5].map((n) => addMonths(month, n)).map((m) => ({ month: m, ...billingWindow(m, now) }));
    const [listings, offs] = await Promise.all([listingsIn(months.at(-1).start, months[0].end, shop._id), offsOf({ _id: shop._id })]);
    bills = months.map((m) => ({ month: m.month, open: m.open, paise: summarize(listings, m.start, m.end, offs).get(String(shop._id))?.paise || 0 })).filter((b) => b.paise > 0);
  }
  return { boosts, missed, refund: boosts.reduce((t, b) => t + b.back.amount, 0), fee, bills };
}
