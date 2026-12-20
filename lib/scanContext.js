// Numbers that help the admin judge whether a burst of scans is real: today's and yesterday's scans against a
// usual day, and how much of it came from one shop. Read-only.
import { addDaysKey } from "@/lib/stats";
import { ensureAllDailyCounts, istDayKey } from "@/lib/totals";
import ShopDay from "@/models/ShopDay";
import Shop from "@/models/Shop";

export async function scanContext() {
  await ensureAllDailyCounts();
  const today = istDayKey(new Date());
  const from = addDaysKey(today, -15);
  const perDay = await ShopDay.aggregate([{ $match: { day: { $gte: from } } }, { $group: { _id: "$day", n: { $sum: "$scans" } } }]);
  const byDay = Object.fromEntries(perDay.map((r) => [r._id, r.n]));
  const base = [];
  for (let i = 2; i <= 15; i++) base.push(byDay[addDaysKey(today, -i)] || 0);
  const usual = Math.round(base.reduce((a, b) => a + b, 0) / base.length);
  const recent = await ShopDay.aggregate([
    { $match: { day: { $gte: addDaysKey(today, -1) } } },
    { $group: { _id: "$shopId", n: { $sum: "$scans" } } },
    { $sort: { n: -1 } },
    { $limit: 1 },
  ]);
  const last2 = (byDay[today] || 0) + (byDay[addDaysKey(today, -1)] || 0);
  let top = null;
  if (recent[0] && last2 > 0) {
    const shop = await Shop.findById(recent[0]._id).select("name").lean();
    top = { name: shop?.name || "a shop", share: Math.round((recent[0].n / last2) * 100) };
  }
  return { today: byDay[today] || 0, yesterday: byDay[addDaysKey(today, -1)] || 0, usual, top };
}
