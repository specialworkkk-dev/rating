// "How customers found you": what the Nearby Deals app counted for one shop. Pure, so tests and the page can share it.
// Rows come from the tap records: { day: "YYYY-MM-DD" (India), kind: "open" | "directions" | "call", n }.

const KINDS = ["open", "directions", "call"];
const blank = () => ({ open: 0, directions: 0, call: 0 });
const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 3_600_000;
const dayKey = (ms) => new Date(ms + IST_MS).toISOString().slice(0, 10);

/** The first day of the last `days` days (today counts as one), as "YYYY-MM-DD". */
export const fromDay = (now, days) => dayKey(now.getTime() - (days - 1) * DAY_MS);

/** { today, yesterday, week, month, any } from the tap rows. `week` is the last 7 days and `month` the last 30, both including today. */
export function numbersFrom(rows, now = new Date()) {
  const today = dayKey(now.getTime());
  const yesterday = dayKey(now.getTime() - DAY_MS);
  const week = fromDay(now, 7);
  const month = fromDay(now, 30);
  const out = { today: blank(), yesterday: blank(), week: blank(), month: blank(), any: false };
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!KINDS.includes(r?.kind) || typeof r.day !== "string" || !(r.n > 0) || r.day > today || r.day < month) continue;
    out.any = true;
    out.month[r.kind] += r.n;
    if (r.day >= week) out.week[r.kind] += r.n;
    if (r.day === today) out.today[r.kind] += r.n;
    if (r.day === yesterday) out.yesterday[r.kind] += r.n;
  }
  return out;
}
