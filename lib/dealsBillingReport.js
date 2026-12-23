import { connectDB } from "@/lib/db";
import { billingWindow, listingsIn } from "@/lib/dealsBilling";
import { chargeDays, dueState, summarize } from "@/lib/dealsBillingCore";
import { istToday } from "@/lib/dealsCore";
import Shop from "@/models/Shop";

/**
 * The bill for a month: one row per shop, and under it each product with its days.
 * The current month counts days up to today ("so far"); a finished month counts all of it.
 */
export async function monthReport(month, now = new Date()) {
  const w = billingWindow(month, now);
  const listings = await listingsIn(w.start, w.end);
  const sums = summarize(listings, w.start, w.end);
  await connectDB();
  // Shops on one fixed monthly price are listed on their own, not by product-days.
  const [shops, flatShops] = await Promise.all([Shop.find({ _id: { $in: [...sums.keys()] } }).select("name slug dealsFee").lean(), Shop.find({ dealsFee: { $gt: 0 } }).select("name slug dealsFee dealsDue").sort({ name: 1 }).lean()]);
  const names = new Map(shops.map((s) => [String(s._id), s]));
  const today = istToday(now);
  const flat = flatShops.map((s) => ({ shopId: String(s._id), name: s.name, slug: s.slug, fee: s.dealsFee, due: s.dealsDue || null, ...(dueState(s.dealsDue, today) || {}) }));
  const flatTotal = flat.reduce((t, f) => t + Math.round(f.fee * 100), 0);
  const rows = [...sums.entries()].filter(([id]) => !(names.get(id)?.dealsFee > 0)).map(([id, s]) => ({
    shopId: id,
    name: names.get(id)?.name || "(deleted shop)",
    slug: names.get(id)?.slug || "",
    ...s,
    items: listings
      .filter((l) => String(l.shopId) === id)
      .map((l) => ({ name: l.name || "", price: l.price, from: l.from, to: l.to, days: chargeDays(l, w.start, w.end) }))
      .filter((i) => i.days > 0)
      .sort((a, b) => a.from.localeCompare(b.from) || a.name.localeCompare(b.name)),
  }));
  rows.sort((a, b) => b.paise - a.paise || a.name.localeCompare(b.name));
  const total = rows.reduce((t, r) => ({ products: t.products + r.products, days: t.days + r.days, paise: t.paise + r.paise }), { products: 0, days: 0, paise: 0 });
  return { month, start: w.start, end: w.end, open: w.open, rows, total, flat, flatTotal };
}
