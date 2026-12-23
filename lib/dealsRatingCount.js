import { getDays, getMonths, getTotals, istDayKey, istMonthKey } from "@/lib/totals";

/**
 * How many ratings a shop got: today, this month and all time, plus the all-time average and star split
 * (numbers only). Read from the running counts, so it stays fast however many ratings come in.
 */
export async function ratingStats(shopId, now = new Date()) {
  const day = istDayKey(now);
  const month = istMonthKey(now);
  const [totals, days, months] = await Promise.all([getTotals(shopId), getDays(shopId, day, day), getMonths(shopId, [month])]);
  const n = (d) => (d ? (d.happy || 0) + (d.unhappy || 0) : 0);
  const stars = { 5: totals.stars?.[5] || 0, 4: totals.stars?.[4] || 0, 3: totals.stars?.[3] || 0, 2: totals.stars?.[2] || 0, 1: totals.stars?.[1] || 0 };
  const all = totals.ratings || 0;
  const sum = Object.entries(stars).reduce((t, [s, c]) => t + Number(s) * c, 0);
  return { today: n(days[day]), month: n(months[month]), all, average: all ? Math.round((sum / all) * 10) / 10 : null, stars };
}

export { ratingStats as ratingCounts };
