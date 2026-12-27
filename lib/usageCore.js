// Hosting-allowance maths for the admin Services page and the usage alert. Pure (no database), so tests can use it.
// The Vercel allowances that matter: function calls a month AND requests a month (every page, file and API call that reaches Vercel's network).

/** Measured on a real phone-sized browser after the counts were batched into one request and the shop links stopped pre-loading: a new customer's first visit makes about 11 requests, a returning one about 4 (the files are kept on the phone), a mix about 7. */
export const NEARBY_REQUESTS_PER_VISIT = 7;
/** The app's own server calls per visit (the one batched "counts" request, sometimes the list or the walking switches); the pages come from the network cache. */
export const NEARBY_CALLS_PER_VISIT = 2;
/** A counted rating-side call (scan, rating, Google tap, feedback) also loads a page and its files. */
export const RATING_REQUESTS_PER_CALL = 2;

/** Requests in a stretch: Nearby Deals visits plus the rating side's calls. */
export const requestsOf = (nearbyVisits, ratingCalls) => Math.round((nearbyVisits || 0) * NEARBY_REQUESTS_PER_VISIT + (ratingCalls || 0) * RATING_REQUESTS_PER_CALL);

const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The day the allowance runs out at this pace ("YYYY-MM-DD"), today if it already has, or null when it lasts to the end of the month. */
export function runOutDay({ used, perDay, limit, today, monthEnd }) {
  if (!(limit > 0)) return null;
  if (used >= limit) return today;
  if (!(perDay > 0)) return null;
  const day = addDays(today, Math.ceil((limit - used) / perDay));
  return day <= monthEnd ? day : null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-01-25" -> "25 Jan". */
export const shortDay = (day) => (/^\d{4}-\d{2}-\d{2}$/.test(day) ? `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}` : "");

const RANK = { ok: 0, warning: 1, critical: 2 };
export const levelRank = (l) => RANK[l] ?? 0;

/**
 * What to warn about. `v` has { percent, projectedPercent, reqPercent, reqProjectedPercent, reqRunOut, commercialWarning }, `m` has { percent }.
 * Returns [{ id, level: "warning" | "critical", text }].
 */
export function buildAlerts(v, m) {
  const out = [];
  const lvl = (p) => (p >= 90 ? "critical" : "warning");
  if (m?.percent >= 80) out.push({ id: "db", level: lvl(m.percent), text: `Database is ${Math.round(m.percent)}% full` });
  if (v.reqPercent >= 70) out.push({ id: "req", level: lvl(v.reqPercent), text: `Vercel has used about ${Math.round(v.reqPercent)}% of this month’s requests${v.reqRunOut ? `, and runs out around ${shortDay(v.reqRunOut)}` : ""}` });
  else if (v.reqProjectedPercent >= 100) out.push({ id: "reqproj", level: "warning", text: `Vercel requests will pass the plan’s limit this month${v.reqRunOut ? `, around ${shortDay(v.reqRunOut)}` : ""}` });
  if (v.percent >= 70) out.push({ id: "calls", level: lvl(v.percent), text: `Vercel has used about ${Math.round(v.percent)}% of this month’s function calls` });
  else if (v.projectedPercent >= 100) out.push({ id: "callsproj", level: "warning", text: "Vercel function calls will pass the plan’s limit this month" });
  if (v.commercialWarning) out.push({ id: "commercial", level: "warning", text: "Vercel’s free plan is for non-commercial use, and you have paying shops" });
  return out;
}

/** A short label of the current state, so a message is sent only when it changes (not every hour): month + each alert id with its level. */
export const alertSignature = (month, alerts) => `${month}|${alerts.map((a) => `${a.id}:${a.level}`).sort().join(",")}`;

/** The message sent to the admin. */
export const alertMessage = (alerts, appName = "Review Booster") => `⚠️ ${appName}: hosting usage\n\n${alerts.map((a) => `${a.level === "critical" ? "🔴" : "🟠"} ${a.text}`).join("\n")}\n\nOpen Admin → Services to see the numbers. On Vercel's free plan, going over a limit can pause the whole site (rating pages too).`;

/** Decide whether to send: only when there is something to say and it differs from the last message sent. */
export const shouldSend = (alerts, month, lastSignature) => alerts.length > 0 && alertSignature(month, alerts) !== lastSignature;
