// Admin → Deals → Billing, Overdue and Payments: what the admin does with a shop on a fixed monthly price (lari wala).
// Every change is one guarded write on the shop: it happens only if the price, due date and state are still what the admin saw.
import mongoose from "mongoose";
import { clearAdminShops } from "@/lib/adminHome";
import { connectDB } from "@/lib/db";
import { clearNearbyCache, tapTotals } from "@/lib/deals";
import { istToday } from "@/lib/dealsCore";
import { fromDay } from "@/lib/dealsNumbersCore";
import { backStatus, backUpdate, moneyOf, payPeriod, payStart, repeatSteps, stoppedOn, withNext } from "@/lib/feeCore";
import { OFF_FIELDS, offUpdate } from "@/lib/offDaysCore";
import { clearShopCache } from "@/lib/shopCache";
import { healPayments, record } from "@/lib/shopPayments";
import Shop from "@/models/Shop";
import ShopPayment from "@/models/ShopPayment";

export const FEE_FIELDS = "dealsFee dealsDue dealsLastPay dealsStop status pausedAt pausedFrom updatedAt";
const CONTACT = "contactName contactPhone contactPhone2";
const CHANGED = { error: "This shop has just changed. Refresh the page.", status: 409 };
const GONE = { error: "Shop not found", status: 404 };
const NO_FEE = { error: "This shop has no fixed monthly price.", status: 409 };

const load = async (id, more = "") => {
  await connectDB();
  return Shop.findById(id).select(`name slug ${FEE_FIELDS} ${more}`).lean();
};
/** Only if nothing the decision was based on has changed since it was read. */
const asRead = (s) => ({ _id: s._id, dealsFee: s.dealsFee ?? null, dealsDue: s.dealsDue ?? null, status: s.status, pausedAt: s.pausedAt ?? null, "dealsStop.settled": s.dealsStop?.settled ?? null });
/** Did the admin's screen show the shop as it is now? */
const seenIt = (s, seen) => (seen?.due || null) === (s.dealsDue || null) && Number(seen?.fee) === s.dealsFee;

/**
 * The shop has paid: the due date moves on and the payment is kept. It is for one month from the old due date (from today when the shop was hidden
 * since), or, when the admin chose them, for the days `own.from` to `own.to` (last day) and `own.amount` rupees.
 */
export async function markPaid(id, seen, by, own = {}) {
  const shop = await load(id, OFF_FIELDS);
  if (!shop) return GONE;
  if (!(shop.dealsFee > 0)) return NO_FEE;
  if (!seen.due || seen.due !== shop.dealsDue || (seen.fee !== undefined && Number(seen.fee) !== shop.dealsFee)) return CHANGED;
  if (shop.status === "paused") return { error: "This shop is not shown now. Press “Show again” first, then “Mark paid”.", status: 409 };
  const today = istToday();
  const { error, ...period } = payPeriod({ fee: shop.dealsFee, due: shop.dealsDue, start: payStart(shop, today), today, from: own.from, to: own.to });
  if (error) return { error, status: 400 };
  // `prev`: the payment that covers the days up to the old due date ("Show again" may have moved that date, so it can't be found by it).
  const prev = shop.dealsLastPay?.to === shop.dealsDue ? shop.dealsLastPay.id : null;
  const pay = { id: new mongoose.Types.ObjectId(), ...period, ...(own.amount ? { amount: own.amount } : {}), on: today, was: shop.dealsDue, by, ...(prev ? { prev } : {}) };
  await healPayments([shop]); // (the one before, if it is not on the list yet: only the shop knows it)
  const res = await Shop.updateOne(asRead(shop), { $set: { dealsDue: pay.to, dealsLastPay: pay } });
  if (!res.matchedCount) return CHANGED;
  await record(shop, pay);
  await clearAdminShops(); // the "unpaid" list on the Shops page
  return { ok: true, due: pay.to, amount: pay.amount };
}

/** Stops showing the shop to customers. Nothing is deleted; it is the same pause as on the shop's Plan tab. */
export async function stopShowing(id, seen) {
  const shop = await load(id, OFF_FIELDS);
  if (!shop) return GONE;
  if (!(shop.dealsFee > 0)) return NO_FEE;
  if (shop.status === "paused" || !seenIt(shop, seen)) return CHANGED;
  const paused = { status: "paused", pausedAt: new Date(), pausedFrom: shop.status };
  const off = offUpdate(shop, { ...shop, ...paused });
  const res = await Shop.updateOne(asRead(shop), { $set: { ...paused, ...off.set }, $unset: { dealsStop: "" }, ...off.push });
  if (!res.matchedCount) return CHANGED;
  await shopChanged(shop.slug);
  return { ok: true };
}

/** Shows it again, with the due date moved on by the days it was hidden. */
export async function showAgain(id, seen) {
  const shop = await load(id, OFF_FIELDS);
  if (!shop) return GONE;
  if (!(shop.dealsFee > 0)) return NO_FEE;
  if (shop.status !== "paused" || !seenIt(shop, seen)) return CHANGED;
  const back = backStatus(shop);
  if (back.over) return { error: "This shop’s plan or trial date is over, so it would still be hidden. Set a new date on its Plan tab first.", status: 409 };
  const fee = backUpdate(shop);
  const off = offUpdate(shop, { ...shop, status: back.status, pausedAt: undefined });
  const res = await Shop.updateOne(asRead(shop), { $set: { status: back.status, ...off.set, ...fee.set }, $unset: { pausedAt: "", ...fee.unset }, ...off.push });
  if (!res.matchedCount) return CHANGED;
  await shopChanged(shop.slug);
  return { ok: true, due: fee.set.dealsDue || null };
}

/** A stopped shop: its left-over money was given back, or it paid the days it was shown. `on` false takes that back. */
export async function settleStop(id, seen, on, by) {
  const shop = await load(id);
  if (!shop) return GONE;
  if (!(shop.dealsFee > 0)) return NO_FEE;
  if (shop.status !== "paused" || !seenIt(shop, seen) || Boolean(shop.dealsStop?.settled) === on) return CHANGED;
  if (!on) {
    const res = await Shop.updateOne(asRead(shop), { $unset: { dealsStop: "" } });
    if (!res.matchedCount) return CHANGED;
    if (shop.dealsStop.payId) await ShopPayment.deleteOne({ _id: shop.dealsStop.payId, shopId: shop._id });
  } else {
    const money = moneyOf(shop);
    if (!money || !(money.rupees > 0)) return { error: "There is no money to settle for this shop.", status: 409 };
    const pay = { id: new mongoose.Types.ObjectId(), amount: money.rupees, on: istToday(), by };
    const settled = money.state === "owes" ? "paid" : "returned";
    const res = await Shop.updateOne(asRead(shop), { $set: { dealsStop: { settled, amount: pay.amount, payId: pay.id } } });
    if (!res.matchedCount) return CHANGED;
    await record(shop, pay, settled === "paid" ? "part" : "return");
  }
  await clearAdminShops();
  return { ok: true };
}

async function shopChanged(slug) {
  clearShopCache(slug);
  clearNearbyCache();
  await clearAdminShops();
}

/** Takes a payment off the list (pressed by mistake). The due date goes back too when nothing has changed it since. */
export async function removePayment(payId) {
  await connectDB();
  const pay = await ShopPayment.findById(payId).lean();
  if (!pay) return { error: "This payment is not on the list any more. Refresh the page.", status: 404 };
  if (pay.kind !== "month") {
    const res = await Shop.updateOne({ _id: pay.shopId, "dealsStop.payId": pay._id }, { $unset: { dealsStop: "" } });
    await ShopPayment.deleteOne({ _id: pay._id });
    if (res.matchedCount) await clearAdminShops();
    return { ok: true, due: null };
  }
  // First the shop (it would put the payment back on the list), then the list.
  // The payment before it covers the days up to the old due date: the shop remembers that one again, else its days would look unpaid for.
  const prev =
    (pay.prev && (await ShopPayment.findOne({ _id: pay.prev, shopId: pay.shopId, kind: "month" }).lean())) ||
    (await ShopPayment.findOne({ shopId: pay.shopId, kind: "month", _id: { $ne: pay._id }, to: pay.was }).sort({ on: -1, _id: -1 }).lean());
  const last = prev && { id: prev._id, amount: prev.amount, on: prev.on, from: prev.from, to: pay.was, was: prev.was, by: prev.by, months: prev.months, days: prev.days, ...(prev.prev ? { prev: prev.prev } : {}) };
  const back = await Shop.updateOne({ _id: pay.shopId, "dealsLastPay.id": pay._id, dealsDue: pay.to }, { $set: { dealsDue: pay.was, ...(last ? { dealsLastPay: last } : {}) }, $unset: { dealsStop: "", ...(last ? {} : { dealsLastPay: "" }) } }); // (what was settled was worked out from the date that now goes back)
  if (!back.matchedCount) await Shop.updateOne({ _id: pay.shopId, "dealsLastPay.id": pay._id }, { $unset: { dealsLastPay: "" } });
  await ShopPayment.deleteOne({ _id: pay._id });
  await clearAdminShops();
  return { ok: true, due: back.matchedCount ? pay.was : null };
}

export async function setPaidBefore(id, months) {
  await connectDB();
  const res = await Shop.updateOne({ _id: id }, months > 0 ? { $set: { dealsPaidBefore: months } } : { $unset: { dealsPaidBefore: "" } });
  return res.matchedCount ? { ok: true, months } : GONE;
}

/** What the buttons and the WhatsApp message on the Billing, Overdue and Payments pages need, for these shop ids: Map(id -> ...). */
export async function feeDesk(ids) {
  await connectDB();
  const [shops, taps] = await Promise.all([
    Shop.find({ _id: { $in: ids } }).select(`name ${FEE_FIELDS} ${OFF_FIELDS} ${CONTACT}`).lean(),
    tapTotals(fromDay(new Date(), 30)).catch(() => null), // (a counting problem must not stop the page)
  ]);
  const today = istToday();
  return new Map(
    shops.map((s) => {
      const t = taps?.[String(s._id)];
      return [
        String(s._id),
        {
          shopId: String(s._id),
          name: s.name,
          fee: s.dealsFee || 0,
          due: s.dealsDue || null,
          payFrom: payStart(s, today),
          today,
          stopped: stoppedOn(s),
          money: s.dealsFee > 0 ? moneyOf(s, today) : null,
          contact: s.contactName || "",
          phone: s.contactPhone || "",
          phone2: s.contactPhone2 || "",
          numbers: taps ? { open: t?.open || 0, directions: t?.directions || 0, call: t?.call || 0 } : null,
        },
      ];
    })
  );
}

/** Every shop that pays, or paid, a fixed monthly price, with the months it has paid. */
async function payers(today) {
  const shops = await Shop.find({ $or: [{ dealsFee: { $gt: 0 } }, { dealsPaidBefore: { $gt: 0 } }, { "dealsLastPay.id": { $exists: true } }] })
    .select(`name dealsPaidBefore ${FEE_FIELDS}`)
    .lean();
  await healPayments(shops);
  const counts = await ShopPayment.aggregate([{ $match: { kind: "month" } }, { $group: { _id: "$shopId", n: { $sum: { $ifNull: ["$months", 1] } }, last: { $max: "$on" }, to: { $max: "$to" }, gone: { $max: "$shopGone" }, before: { $max: "$before" } } }]);
  const by = new Map(counts.map((c) => [String(c._id), c]));
  const have = new Set(shops.map((s) => String(s._id)));
  const others = counts.filter((c) => !c.gone && !have.has(String(c._id))).map((c) => c._id); // paid once, not on a fixed price any more
  if (others.length) shops.push(...(await Shop.find({ _id: { $in: others } }).select(`name dealsPaidBefore ${FEE_FIELDS}`).lean()));
  const rows = shops.map((s) => {
    const c = by.get(String(s._id));
    by.delete(String(s._id));
    const before = s.dealsPaidBefore || 0;
    return { id: String(s._id), name: s.name, before, recorded: c?.n || 0, paid: before + (c?.n || 0), last: c?.last || null, fee: s.dealsFee || 0, due: s.dealsDue || null, until: c?.to || null, stopped: stoppedOn(s), gone: false };
  });
  for (const [id, c] of by) rows.push({ id, name: "(deleted shop)", before: c.before || 0, recorded: c.n, paid: (c.before || 0) + c.n, last: c.last, fee: 0, due: null, stopped: null, gone: true });
  rows.sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
  return withNext(rows, today);
}

/** The Payments page: who paid again, the shops that did not (fewest months first), and every shop with its months. */
export async function paymentsOverview() {
  await connectDB();
  const all = await payers(istToday());
  const paid = all.filter((s) => s.paid > 0);
  const lost = paid.filter((s) => s.next === "no");
  return {
    steps: repeatSteps(all),
    lost: lost.filter((s) => !s.gone).sort((a, b) => a.paid - b.paid || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1)),
    lostGone: lost.filter((s) => s.gone).length,
    shops: all.filter((s) => !s.gone),
  };
}

/** What came in during one "YYYY-MM", and one page of it, newest first. */
export async function paymentsOf(month, wanted, per = 50) {
  await connectDB();
  const which = { on: { $gte: `${month}-01`, $lte: `${month}-31` } };
  const sums = Object.fromEntries((await ShopPayment.aggregate([{ $match: which }, { $group: { _id: "$kind", n: { $sum: 1 }, rupees: { $sum: "$amount" } } }])).map((x) => [x._id, x]));
  const total = Object.values(sums).reduce((t, x) => t + x.n, 0);
  const pages = Math.max(1, Math.ceil(total / per));
  const page = Math.min(Math.max(1, Math.floor(Number(wanted)) || 1), pages);
  const docs = await ShopPayment.find(which).sort({ on: -1, _id: -1 }).skip((page - 1) * per).limit(per).lean();
  // The month number is worked out, so it stays right when a payment is removed or "paid before" is changed.
  const ids = [...new Set(docs.map((d) => String(d.shopId)))];
  const [every, shops] = await Promise.all([ShopPayment.find({ shopId: { $in: ids }, kind: "month" }).select("shopId on months").sort({ on: 1, _id: 1 }).lean(), Shop.find({ _id: { $in: ids } }).select("name dealsPaidBefore").lean()]);
  const shopOf = new Map(shops.map((s) => [String(s._id), s]));
  const nth = new Map();
  const count = new Map();
  for (const e of every) {
    const k = String(e.shopId);
    count.set(k, (count.get(k) || 0) + (e.months || 1));
    nth.set(String(e._id), count.get(k));
  }
  const rows = docs.map((d) => {
    const s = shopOf.get(String(d.shopId));
    return { id: String(d._id), shopId: s ? String(d.shopId) : null, name: s?.name || d.shopName || "(deleted shop)", kind: d.kind, amount: d.amount, on: d.on, from: d.from || null, to: d.to || null, by: d.by || "", month: d.kind === "month" ? (s ? s.dealsPaidBefore || 0 : d.before || 0) + nth.get(String(d._id)) : null, months: d.months || 1 };
  });
  return { rows, total, page, pages, per, in: (sums.month?.rupees || 0) + (sums.part?.rupees || 0), out: sums.return?.rupees || 0 };
}
