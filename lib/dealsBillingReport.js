import { connectDB } from "@/lib/db";
import { billingWindow, listingsIn } from "@/lib/dealsBilling";
import { chargeDays, summarize } from "@/lib/dealsBillingCore";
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
  const shops = await Shop.find({ _id: { $in: [...sums.keys()] } }).select("name slug").lean();
  const names = new Map(shops.map((s) => [String(s._id), s]));
  const rows = [...sums.entries()].map(([id, s]) => ({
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
  return { month, start: w.start, end: w.end, open: w.open, rows, total };
}
