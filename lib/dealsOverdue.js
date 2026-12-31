import { connectDB } from "@/lib/db";
import { overdueRows, totalFee } from "@/lib/dealsOverdueCore";
import { istToday } from "@/lib/dealsCore";
import { FEE_FIELDS, feeDesk } from "@/lib/feeDesk";
import Shop from "@/models/Shop";

const PER = 100; // shops on one page
const CONTACT = "contactName contactPhone contactPhone2";
const late = (today, fields) => Shop.find({ dealsFee: { $gt: 0 }, dealsDue: { $lt: today } }).select(`name slug ${FEE_FIELDS} ${fields}`).lean();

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
  const desk = await feeDesk(rows.map((r) => r.shopId)); // phone numbers, results and money, for this page only
  for (const r of rows) r.desk = desk.get(r.shopId) || null;
  return { rows, count: all.length, rupees: totalFee(all), page, pages, per: PER };
}
