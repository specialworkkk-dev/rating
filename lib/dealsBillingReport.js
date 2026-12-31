import { connectDB } from "@/lib/db";
import { billingWindow, listingsIn, offsOf } from "@/lib/dealsBilling";
import { adder, chargeDays, csvCell, describe, dueState } from "@/lib/dealsBillingCore";
import { istToday } from "@/lib/dealsCore";
import { stoppedOn } from "@/lib/feeCore";
import DealListing from "@/models/DealListing";
import Shop from "@/models/Shop";

/** The documents of these ids, some thousands at a time. */
async function byIds(ids, fields) {
  const out = [];
  for (let i = 0; i < ids.length; i += 5000) out.push(...(await Shop.find({ _id: { $in: ids.slice(i, i + 5000) } }).select(fields).lean()));
  return out;
}

/**
 * The bill for a month: one row per shop (most money first), the totals, and the shops on one fixed monthly price.
 * The current month counts days up to today ("so far"); a finished month counts all of it.
 * The products under each shop are read apart, for the shops that are shown (withItems).
 */
export async function monthReport(month, now = new Date()) {
  const w = billingWindow(month, now);
  await connectDB();
  // Shops on one fixed monthly price are listed on their own, not by product-days: their listings are not needed.
  const [flatShops, listed, offs] = await Promise.all([Shop.find({ dealsFee: { $gt: 0 } }).select("name slug dealsFee dealsDue status pausedAt updatedAt").lean(), DealListing.distinct("shopId"), offsOf()]);
  const fixed = new Set(flatShops.map((s) => String(s._id)));
  const perDay = listed.filter((id) => !fixed.has(String(id)));
  const groups = [];
  if (perDay.length > listed.length / 2) groups.push({}); // most shops pay per day: go through the whole month at once
  else for (let i = 0; i < perDay.length; i += 1000) groups.push({ shopId: { $in: perDay.slice(i, i + 1000) } });
  // Only the figures of each listing pass through here, one after another: the names are not needed for the sums.
  const bill = adder(w.start, w.end, offs);
  for (const g of groups) {
    const figures = DealListing.find({ ...g, from: { $lte: w.end }, to: { $gte: w.start } }).select("shopId dealId price from to hides").lean().cursor({ batchSize: 2000 });
    for await (const l of figures) if (!fixed.has(String(l.shopId))) bill.add(l);
  }
  const sums = bill.sums();
  const today = istToday(now);
  const flat = flatShops
    .map((s) => ({ shopId: String(s._id), name: s.name, slug: s.slug, fee: s.dealsFee, due: s.dealsDue || null, stopped: stoppedOn(s), ...(dueState(s.dealsDue, stoppedOn(s) || today) || {}) }))
    .sort((a, b) => (a.name === b.name ? (a.shopId < b.shopId ? -1 : 1) : a.name < b.name ? -1 : 1));
  const flatTotal = flat.reduce((t, f) => t + (f.stopped ? 0 : Math.round(f.fee * 100)), 0); // (a shop that is not shown pays nothing now);
  const names = new Map((await byIds([...sums.keys()], "name slug")).map((s) => [String(s._id), s]));
  const rows = [...sums.entries()].map(([id, s]) => ({ shopId: id, name: names.get(id)?.name || "(deleted shop)", slug: names.get(id)?.slug || "", ...s }));
  rows.sort((a, b) => b.paise - a.paise || a.name.localeCompare(b.name) || (a.shopId < b.shopId ? -1 : 1));
  const total = rows.reduce((t, r) => ({ products: t.products + r.products, days: t.days + r.days, paise: t.paise + r.paise }), { products: 0, days: 0, paise: 0 });
  return { month, start: w.start, end: w.end, open: w.open, rows, total, flat, flatTotal };
}

/** These rows of a report, each with its products and their days. */
export async function withItems(rows, { start, end }) {
  const items = new Map(rows.map((r) => [r.shopId, []]));
  const ids = { $in: rows.map((r) => r.shopId) };
  const [listings, offs] = await Promise.all([listingsIn(start, end, ids), offsOf({ _id: ids })]);
  for (const l of listings) {
    const days = chargeDays(l, start, end, offs.get(String(l.shopId)));
    if (days > 0) items.get(String(l.shopId)).push({ name: l.name || "", price: l.price, from: l.from, to: l.to, days });
  }
  return rows.map((r) => ({ ...r, items: items.get(r.shopId).sort((a, b) => a.from.localeCompare(b.from) || a.name.localeCompare(b.name)) }));
}

const line = (cells) => `${cells.map(csvCell).join(",")}\r\n`;
const rs = (paise) => (paise / 100).toFixed(2);

/** The whole month as a spreadsheet file, piece by piece: one line per shop, or (`detail`) one per product. */
export async function* reportCsv(r, detail) {
  const { month } = r;
  if (detail) {
    yield `\uFEFF${line(["Month", "Shop", "Product", "Listed on", "Last day", "Days charged", "Price per day (₹)", "Amount (₹)"])}`;
    for (let i = 0; i < r.rows.length; i += 200) {
      const some = await withItems(r.rows.slice(i, i + 200), r);
      yield some.flatMap((row) => row.items.map((it) => line([month, row.name, it.name, it.from, it.to, it.days, it.price.toFixed(2), rs(Math.round(it.price * 100) * it.days)]))).join("");
    }
    return;
  }
  yield `\uFEFF${line(["Month", "Shop", "Products", "Product-days", "How it adds up", "Amount (₹)"])}`;
  for (let i = 0; i < r.rows.length; i += 1000) yield r.rows.slice(i, i + 1000).map((row) => line([month, row.name, row.products, row.days, describe(row), rs(row.paise)])).join("");
  yield line(["", "Total", r.total.products, r.total.days, "", rs(r.total.paise)]);
  for (let i = 0; i < r.flat.length; i += 1000) yield r.flat.slice(i, i + 1000).map((f) => line([month, f.name, "", "", `Fixed monthly price${month === istToday().slice(0, 7) ? "" : " (as it is today)"}, ${f.stopped ? `not shown to customers since ${f.stopped}, nothing to pay now` : `next payment due ${f.due || "not set"}`}`, rs(f.stopped ? 0 : Math.round(f.fee * 100))])).join("");
}
