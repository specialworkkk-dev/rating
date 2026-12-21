// Every 2 months the owner is asked whether to delete feedback older than 2
// months (it holds customers' names and phone numbers). It's only a question:
// if they keep it or ignore it, nothing is deleted.
import Feedback from "@/models/Feedback";

export const REMINDER_MONTHS = 2;
export const SNOOZE_DAYS = 7;

/** n calendar months before `now`, never spilling into the month after (31 Mar minus 1 month is 28 Feb, not 3 Mar). */
export const monthsAgo = (n, now = new Date()) => {
  const d = new Date(now);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() - n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d;
};

/** Number of old messages to ask about, or 0 when the pop-up shouldn't show now. */
export async function feedbackReminderCount(shop, now = new Date()) {
  const r = shop?.feedbackReminder || {};
  if (r.snoozeUntil && new Date(r.snoozeUntil) > now) return 0;
  if (r.answeredAt && new Date(r.answeredAt) > monthsAgo(REMINDER_MONTHS, now)) return 0;
  return Feedback.countDocuments({ shopId: shop._id, createdAt: { $lt: monthsAgo(REMINDER_MONTHS, now) } });
}
