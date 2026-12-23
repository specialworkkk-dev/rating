import { getDays, getMonths, getTotals, istDayKey, istMonthKey } from "@/lib/totals";

/** How many ratings a shop got: today, this month and all time (numbers only), read from the running counts. */
export async function ratingCounts(shopId, now = new Date()) {
  const day = istDayKey(now);
  const month = istMonthKey(now);
  const [totals, days, months] = await Promise.all([getTotals(shopId), getDays(shopId, day, day), getMonths(shopId, [month])]);
  const n = (d) => (d ? (d.happy || 0) + (d.unhappy || 0) : 0);
  return { today: n(days[day]), month: n(months[month]), all: totals.ratings || 0 };
}
