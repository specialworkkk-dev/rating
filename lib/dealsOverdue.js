import { connectDB } from "@/lib/db";
import { overdueRows, totalFee } from "@/lib/dealsOverdueCore";
import { istToday } from "@/lib/dealsCore";
import Shop from "@/models/Shop";

const PER = 100; // shops on one page
const CONTACT = "contactName contactPhone contactPhone2";
const late = (today, fields) => Shop.find({ dealsFee: { $gt: 0 }, dealsDue: { $lt: today } }).select(`name slug dealsFee dealsDue ${fields}`).lean();

/** The lari wala shops whose fixed monthly payment is late, most days late first (all of them, for the files). */
export async function overdueShops(now = new Date()) {
  const today = istToday(now);
  await connectDB();
  return { today, rows: overdueRows(await late(today, CONTACT), today) };
}

/** One page of the same list: `count` shops are late in all, `rupees` is what they owe together. The phone numbers are read for this page only. */
export async function overduePage(wanted, now = new Date()) {
  const today = istToday(now);
  await connectDB();
  const all = overdueRows(await late(today, ""), today);
  const pages = Math.max(1, Math.ceil(all.length / PER));
  const page = Math.min(Math.max(1, Math.floor(Number(wanted)) || 1), pages);
  const rows = all.slice((page - 1) * PER, page * PER);
  const contacts = new Map((await Shop.find({ _id: { $in: rows.map((r) => r.shopId) } }).select(CONTACT).lean()).map((s) => [String(s._id), s]));
  for (const r of rows) {
    const c = contacts.get(r.shopId);
    Object.assign(r, { contact: c?.contactName || "", phone: c?.contactPhone || "", phone2: c?.contactPhone2 || "" });
  }
  return { rows, count: all.length, rupees: totalFee(all), page, pages, per: PER };
}
