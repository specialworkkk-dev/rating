import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { dayDiff, monthRange, rulesFor, summarize } from "@/lib/dealsBillingCore";
import { refundFor } from "@/lib/boostCore";
import { unseenTimes } from "@/lib/boostLost";
import { billingWindow } from "@/lib/dealsBilling";
import { offPeriods } from "@/lib/offDaysCore";
import { istToday } from "@/lib/dealsCore";
import { getDealsSettings } from "@/lib/dealsSettings";
import { adminShop } from "@/lib/shopInput";
import { getTermsVersion } from "@/lib/tokenSettings";
import { getTotals, recomputeMonths, ROLLUP_VERSION } from "@/lib/totals";
import AdStat from "@/models/AdStat";
import Boost from "@/models/Boost";
import Deal from "@/models/Deal";
import DealListing from "@/models/DealListing";
import DealReaction from "@/models/DealReaction";
import DealStat from "@/models/DealStat";
import DealTap from "@/models/DealTap";
import Feedback from "@/models/Feedback";
import Follower from "@/models/Follower";
import Offer from "@/models/Offer";
import Shop from "@/models/Shop";
import ShopMonth from "@/models/ShopMonth";
import ShopTotals from "@/models/ShopTotals";
import User from "@/models/User";
import WheelSpin from "@/models/WheelSpin";

/**
 * Everything the closing report needs, read from the database (see lib/shopReportCore.js for how it is laid out).
 * `withFeedback`: include customers' names, phone numbers and messages (only for people allowed to download them).
 * Returns null if the shop doesn't exist.
 */
export async function loadShopReport(shopId, { withFeedback = false, site = "", now = new Date() } = {}) {
  await connectDB();
  const sid = new mongoose.Types.ObjectId(String(shopId));
  const shop = await Shop.findById(sid).lean();
  if (!shop) return null;
  const t = await ShopTotals.findById(sid).select("monthsReady").lean();
  if (t?.monthsReady !== ROLLUP_VERSION) await recomputeMonths(sid);

  const [owner, termsVersion, totals, months, feedback, feedbackCount, followers, offers, spins, deals, stats, clicks, listings, taps, settings, boostDocs] = await Promise.all([
    shop.ownerId ? User.findById(shop.ownerId).select("name email").lean() : null,
    getTermsVersion(),
    getTotals(sid),
    ShopMonth.find({ shopId: sid }).sort({ month: 1 }).lean(),
    withFeedback ? Feedback.find({ shopId: sid }).sort({ createdAt: 1 }).lean() : null,
    Feedback.countDocuments({ shopId: sid }),
    Follower.countDocuments({ shopId: sid }),
    Offer.find({ shopId: sid }).sort({ sentAt: 1 }).lean(),
    WheelSpin.aggregate([{ $match: { shopId: sid } }, { $group: { _id: "$offerId", spins: { $sum: 1 }, used: { $sum: { $cond: [{ $ifNull: ["$redeemedAt", false] }, 1, 0] } } } }]),
    Deal.find({ shopId: sid }).lean(),
    DealStat.aggregate([{ $match: { shopId: sid } }, { $group: { _id: "$dealId", name: { $last: "$name" }, likes: { $sum: "$likes" }, unlikes: { $sum: "$unlikes" }, shares: { $sum: "$shares" }, first: { $min: "$day" }, last: { $max: "$day" } } }]),
    DealReaction.aggregate([{ $match: { shopId: sid, kind: "click" } }, { $group: { _id: "$dealId", n: { $sum: 1 } } }]),
    DealListing.find({ shopId: sid }).lean(),
    DealTap.aggregate([{ $match: { shopId: sid } }, { $group: { _id: { m: { $substrBytes: ["$day", 0, 7] }, k: "$kind" }, n: { $sum: 1 } } }]),
    getDealsSettings(),
    Boost.find({ shopId: sid }).sort({ startsOn: 1, createdAt: 1 }).lean(),
  ]);

  // Offers, with Spin & Win numbers.
  const spinBy = new Map(spins.map((s) => [String(s._id), s]));
  const offerRows = offers.map((o) => ({ sentAt: o.sentAt, text: o.text, endsAt: o.endsAt, followers: o.followers, sentTo: o.sentTo, failed: o.failed, removed: o.removed, redeemed: o.redeemed, spins: spinBy.get(String(o._id))?.spins || 0, prizesUsed: spinBy.get(String(o._id))?.used || 0 }));

  // Nearby Deals products: those still in the database, then removed ones (known from their daily counts or their billing record).
  const today = istToday(now);
  const statBy = new Map(stats.map((s) => [String(s._id), s]));
  const clickBy = new Map(clicks.map((c) => [String(c._id), c.n]));
  const listBy = new Map(); // a product listed more than once has more records: its first and last day over all of them
  for (const l of listings) {
    const id = String(l.dealId || l._id);
    const b = listBy.get(id);
    listBy.set(id, b ? { name: b.name || l.name, from: l.from < b.from ? l.from : b.from, to: l.to > b.to ? l.to : b.to } : { name: l.name, from: l.from, to: l.to });
  }
  const products = [];
  for (const d of deals) {
    const id = String(d._id);
    const s = statBy.get(id) || {};
    const from = istToday(d.createdAt);
    const to = istToday(new Date(Math.min(d.endsAt.getTime(), now.getTime())));
    products.push({ name: d.name, state: d.endsAt >= now ? "Live" : "Ended", oldPrice: d.oldPrice ?? null, newPrice: d.newPrice ?? null, percent: d.percent ?? null, from: d.createdAt, to: d.endsAt < now ? d.endsAt : now, days: Math.max(1, dayDiff(from, to) + 1), likes: s.likes || 0, unlikes: s.unlikes || 0, shares: s.shares || 0, clicks: clickBy.get(id) ?? 0 });
  }
  const have = new Set(deals.map((d) => String(d._id)));
  const names = new Set(deals.map((d) => d.name));
  const dayDate = (k) => (k ? new Date(`${k}T12:00:00+05:30`) : null);
  for (const s of stats) {
    if (have.has(String(s._id))) continue;
    have.add(String(s._id));
    const l = listBy.get(String(s._id));
    const from = l?.from || s.first;
    const to = l?.to || s.last;
    products.push({ name: s.name || "(removed product)", state: "Removed", oldPrice: null, newPrice: null, percent: null, from: dayDate(from), to: dayDate(to), days: from && to ? Math.max(1, dayDiff(from, to) + 1) : null, likes: s.likes, unlikes: s.unlikes, shares: s.shares, clicks: null });
  }
  for (const [product, l] of listBy) {
    if (have.has(product) || names.has(l.name)) continue;
    have.add(product);
    products.push({ name: l.name || "(removed product)", state: "Removed", oldPrice: null, newPrice: null, percent: null, from: dayDate(l.from), to: dayDate(l.to), days: Math.max(1, dayDiff(l.from, l.to) + 1), likes: 0, unlikes: 0, shares: 0, clicks: null });
  }

  // Nearby Deals by month: what customers did with the shop, and what the products cost (not for a fixed-fee shop).
  const flat = shop.dealsFee > 0;
  const rules = rulesFor(shop, settings);
  const monthSet = new Set(taps.map((x) => x._id.m));
  for (const l of listings) for (let c = l.from.slice(0, 7); c <= l.to.slice(0, 7); c = nextMonth(c)) monthSet.add(c);
  const offs = new Map([[String(sid), offPeriods(shop)]]); // days the shop was off are not charged
  let billed = 0;
  const dealMonths = [...monthSet].sort().map((m) => {
    const n = (k) => taps.find((x) => x._id.m === m && x._id.k === k)?.n || 0;
    const w = billingWindow(m, now);
    const sum = w.end >= w.start ? summarize(listings, w.start, w.end, offs).get(String(sid)) : null;
    if (!flat) billed += sum?.paise || 0;
    return { month: m, open: n("open"), directions: n("directions"), call: n("call"), productDays: sum?.days || 0, paise: flat ? null : sum?.paise || 0 };
  });
  const hasDeals = shop.dealsLimit > 0 || products.length > 0 || dealMonths.length > 0;

  // Boosts and shop banners: what was asked and paid for, and what goes back for one that is still to run.
  const [unseen, seen] = await Promise.all([
    unseenTimes(boostDocs.filter((b) => b.status === "paid")),
    AdStat.aggregate([{ $match: { adId: { $in: boostDocs.flatMap((b) => [b._id, b.campaignId]).filter(Boolean) } } }, { $group: { _id: "$adId", views: { $sum: "$views" }, clicks: { $sum: "$clicks" } } }]),
  ]);
  const seenBy = new Map(seen.map((r) => [String(r._id), r]));
  const boosts = boostDocs.map((b) => {
    const back = b.status === "paid" ? refundFor(b, today, unseen.get(String(b._id))) : null;
    const open = back && b.endsOn >= today;
    const n = seenBy.get(String(b.type === "banner" ? b.campaignId : b._id));
    return { type: b.type, area: b.areaLabel || "", startsOn: b.startsOn, endsOn: b.endsOn, days: b.days, price: b.price, status: b.status, open: Boolean(open), paidAt: b.paidAt || null, payRef: b.payRef || "", used: back ? back.used : b.usedDays ?? null, lost: back?.lost || 0, lostAmount: back?.lostAmount || 0, refund: open ? back.amount : b.refundDue ?? null, views: n?.views || 0, clicks: n?.clicks || 0 };
  });

  return {
    site,
    boosts,
    shop: adminShop(shop, owner, termsVersion),
    totals: { ratings: totals.ratings || 0, stars: totals.stars || {}, google: totals.google || 0, scans: totals.scans || 0, direct: totals.direct || 0 },
    months: months.map((m) => ({ month: m.month, happy: m.happy, unhappy: m.unhappy, stars: m.stars, google: m.google, scans: m.scans, direct: m.direct })),
    feedback: feedback ? feedback.map((f) => ({ createdAt: f.createdAt, stars: f.stars, name: f.name, phone: f.phone, message: f.message, isRead: f.isRead })) : null,
    feedbackCount,
    followers,
    offers: offerRows,
    products: hasDeals ? products : [],
    dealMonths: hasDeals ? dealMonths : [],
    deals: hasDeals ? { fee: shop.dealsFee || 0, due: shop.dealsDue || "", price: rules.price, billed } : null,
  };
}

function nextMonth(m) {
  const y = Number(m.slice(0, 4));
  const mo = Number(m.slice(5));
  return mo === 12 ? `${y + 1}-01` : `${m.slice(0, 5)}${String(mo + 1).padStart(2, "0")}`;
}
