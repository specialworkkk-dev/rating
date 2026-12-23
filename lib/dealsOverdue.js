import { connectDB } from "@/lib/db";
import { overdueRows } from "@/lib/dealsOverdueCore";
import { istToday } from "@/lib/dealsCore";
import Shop from "@/models/Shop";

/** The lari wala shops whose fixed monthly payment is late, most days late first. */
export async function overdueShops(now = new Date()) {
  const today = istToday(now);
  await connectDB();
  const shops = await Shop.find({ dealsFee: { $gt: 0 }, dealsDue: { $lt: today } }).select("name slug dealsFee dealsDue contactName contactPhone contactPhone2").limit(2000).lean();
  return { today, rows: overdueRows(shops, today) };
}
