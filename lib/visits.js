// How many customers opened the Nearby Deals app, day by day. A visit is one small record per phone per day (models/DealVisit.js), so that a
// phone counts once; when a day is well over, its total is written down (models/DealVisitDay.js) and the records can go. The numbers the admin
// sees are the same before and after.
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { bulkUpsert } from "@/lib/bulk";
import DealVisit from "@/models/DealVisit";
import DealVisitDay from "@/models/DealVisitDay";

/** The records delete themselves after this long. The day totals are written every night and by the Services page, so this is only the safety net. */
export const VISIT_KEEP_DAYS = 30;

const lastClosed = (now) => istToday(new Date(now.getTime() - 2 * 86_400_000)); // yesterday is still open: a count can come in late

const countRaw = async (match) => (await DealVisit.aggregate([{ $match: match }, { $group: { _id: "$day", n: { $sum: 1 } } }])).map((r) => [r._id, r.n]);
const totals = async (match) => (await DealVisitDay.find({ ...match, n: { $ne: null } }).lean()).map((r) => [r._id, r.n]);
// Phones counted in Redis instead of with a record of their own (the visits queue, lib/countQueue.js). They come on top of the records.
const liveDays = async (match) => (await DealVisitDay.find({ ...match, n: null, live: { $gt: 0 } }).lean()).map((r) => [r._id, r.live]);
const add = (rows, more) => {
  const by = new Map(rows);
  for (const [d, n] of more) by.set(d, (by.get(d) || 0) + n);
  return [...by];
};

/** Write down how many phones Redis has counted on a day so far: [[day, n]]. The number only ever goes up. */
export async function saveLiveVisits(rows) {
  await connectDB();
  await bulkUpsert(DealVisitDay, rows.filter(([, n]) => n > 0).map(([_id, n]) => ({ updateOne: { filter: { _id }, update: { $max: { live: n } }, upsert: true } })));
}

/** Write down the total of every finished day that has none yet. A total that is there is never changed. Returns the days written. */
export async function closeVisitDays(now = new Date()) {
  await connectDB();
  const upTo = lastClosed(now);
  const live = await liveDays({ _id: { $lte: upTo } });
  const days = [...new Set([...(await DealVisit.distinct("day", { day: { $lte: upTo } })), ...live.map(([d]) => d)])].sort();
  if (!days.length) return [];
  const have = new Set((await totals({ _id: { $in: days } })).map(([d]) => d));
  const open = days.filter((d) => !have.has(d));
  if (!open.length) return [];
  const rows = add(await countRaw({ day: { $in: open } }), live);
  await bulkUpsert(DealVisitDay, rows.map(([_id, n]) => ({ updateOne: { filter: { _id }, update: [{ $set: { n: { $ifNull: ["$n", n] } } }], upsert: true } })));
  return open;
}

/** Delete the records of days whose total is written down, a few thousand at a time, until the time is up (the rest go the next night). Returns how many. */
export async function deleteClosedVisits({ budgetMs = 20_000, now = new Date() } = {}) {
  await connectDB();
  const stopAt = Date.now() + budgetMs;
  const left = await DealVisit.distinct("day", { day: { $lte: lastClosed(now) } });
  const days = (await totals({ _id: { $in: left } })).map(([d]) => d);
  let removed = 0;
  while (days.length && Date.now() < stopAt) {
    const ids = (await DealVisit.find({ day: { $in: days } }).select("_id").limit(5000).lean()).map((r) => r._id);
    if (!ids.length) break;
    removed += (await DealVisit.deleteMany({ _id: { $in: ids } })).deletedCount;
  }
  return removed;
}

/**
 * Customers per day since a day: Map(day -> phones). Read in this order because records are only ever deleted after their day's total is there:
 * a day being closed at this very moment is either still whole, or its total is found the second time.
 */
export async function visitsByDay(from) {
  await connectDB();
  const done = await totals({ _id: { $gte: from } });
  const open = { $gte: from, $nin: done.map(([d]) => d) };
  const raw = add(await countRaw({ day: open }), await liveDays({ _id: open }));
  const late = raw.length ? await totals({ _id: { $in: raw.map(([d]) => d) } }) : [];
  return new Map([...raw, ...done, ...late]);
}
