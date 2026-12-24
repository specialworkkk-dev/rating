import { connectDB } from "@/lib/db";
import { fromDay, numbersFrom } from "@/lib/dealsNumbersCore";
import DealTap from "@/models/DealTap";

/** What customers did with one shop in the Nearby Deals app (opened it, asked for directions, called): today, yesterday, 7 and 30 days. */
export async function shopNumbers(shopId, now = new Date()) {
  await connectDB();
  const rows = await DealTap.aggregate([
    { $match: { shopId, day: { $gte: fromDay(now, 30) } } },
    { $group: { _id: { day: "$day", kind: "$kind" }, n: { $sum: 1 } } },
  ]);
  return numbersFrom(rows.map((r) => ({ day: r._id.day, kind: r._id.kind, n: r.n })), now);
}
