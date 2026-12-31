// Usage of the outside services, for the admin "Services" page.
// MongoDB numbers are exact (read from the database itself). Vercel numbers
// are estimated from the visits the app already counts.
import { backupStoreReady } from "@/lib/backupBucket";
import { noteUsagePercent } from "@/lib/economy";
import mongoose from "mongoose";
import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { adminAlertChat, sendTelegramText, telegramStatus } from "@/lib/telegramSend";
import AppSetting from "@/models/AppSetting";
import { getRawKeepSetting } from "@/lib/dataSettings";
import { planOf, usageLevel } from "@/lib/servicePlans";
import { ensureAllMonthlyCounts, istDayKey, istMonthKey } from "@/lib/totals";
import { addDaysKey } from "@/lib/stats";
import { alertMessage, buildAlerts, NEARBY_CALLS_PER_VISIT, requestsOf, runOutDay, shouldSend, alertSignature } from "@/lib/usageCore";
import { closeVisitDays, visitsByDay } from "@/lib/visits";
import Feedback from "@/models/Feedback";
import ServiceSetting from "@/models/ServiceSetting";
import Shop from "@/models/Shop";
import ShopDay from "@/models/ShopDay";
import ShopMonth from "@/models/ShopMonth";

const TZ = "Asia/Kolkata";
// Besides the counted requests (scan, rating, Google tap, feedback), there
// are reloads, owner dashboards, logins and poster downloads.
const OVERHEAD = 1.25;
const DEFAULT_CALLS_PER_VISIT = 3;
// Measured with 4 lakh test ratings: a rating + a scan ≈ 0.45 KB with indexes.
const DEFAULT_BYTES_PER_VISIT = 450;
/** Remind the admin to download a backup this often. */
export const BACKUP_EVERY_DAYS = 7;

/** The admin's plan, cost and limit for a service (catalog defaults if unset). */
export async function getServiceSetting(id) {
  await connectDB();
  const doc = (await ServiceSetting.findById(id).lean()) || {};
  const plan = planOf(id, doc.plan);
  return {
    plan: plan.id,
    planLabel: plan.label,
    free: plan.free,
    note: plan.note,
    cost: Number.isFinite(doc.cost) ? doc.cost : plan.cost,
    limit: Number.isFinite(doc.limit) ? doc.limit : plan.limit,
    reqLimit: plan.reqLimit || 0, // requests a month the plan includes (Vercel only)
    lastCleanup: doc.lastCleanup?.at ? doc.lastCleanup : null,
    lastBackup: doc.lastBackup?.at ? doc.lastBackup : null,
    lastAuto: doc.lastAuto?.at ? doc.lastAuto : null,
    autoError: doc.autoError?.at ? doc.autoError : null,
  };
}

const monthStart = (key) => new Date(`${key}-01T00:00:00+05:30`);
function lastMonths(n, now = new Date()) {
  const [y, m] = istMonthKey(now).split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return d.toISOString().slice(0, 7);
  }).reverse();
}
const daysInMonth = (key) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** Visits and requests over the last 30 days, all shops together. */
async function recentActivity(now = new Date()) {
  const today = istDayKey(now);
  const from = addDaysKey(today, -29);
  const [[sum] = [], first, feedback] = await Promise.all([
    ShopDay.aggregate([
      { $match: { day: { $gte: from, $lte: today } } },
      {
        $group: {
          _id: null,
          scans: { $sum: "$scans" },
          ratings: { $sum: { $add: ["$happy", "$unhappy"] } },
          google: { $sum: "$google" },
          direct: { $sum: { $ifNull: ["$direct", 0] } },
        },
      },
    ]),
    ShopDay.findOne().sort({ day: 1 }).select("day").lean(),
    Feedback.countDocuments({ createdAt: { $gte: new Date(`${from}T00:00:00+05:30`) } }),
  ]);
  const s = sum || { scans: 0, ratings: 0, google: 0, direct: 0 };
  // A new app has fewer than 30 days of history; average over what exists.
  const sinceFirst = first ? Math.round((new Date(`${today}T00:00:00Z`) - new Date(`${first.day}T00:00:00Z`)) / 864e5) + 1 : 1;
  const days = Math.min(30, Math.max(1, sinceFirst));
  const visits = Math.max(s.scans, s.ratings);
  const calls = (s.scans + s.ratings + s.google + s.direct + feedback) * OVERHEAD;
  return { days, visitsPerDay: visits / days, callsPerDay: calls / days, callsPerVisit: visits >= 50 ? calls / visits : DEFAULT_CALLS_PER_VISIT };
}

export async function getVercelUsage(now = new Date()) {
  await connectDB();
  await ensureAllMonthlyCounts(); // (normally nothing to do)
  const [setting, recent] = await Promise.all([getServiceSetting("vercel"), recentActivity(now)]);
  const keys = lastMonths(6, now);
  const today = istDayKey(now);
  await closeVisitDays(now).catch((err) => console.error("[services] could not write down the visits of past days:", err?.message)); // normally the nightly job has done it
  const [rows, fb, payingShops, visits] = await Promise.all([
    ShopMonth.aggregate([
      { $match: { month: { $in: keys } } },
      {
        $group: {
          _id: "$month",
          scans: { $sum: "$scans" },
          ratings: { $sum: { $add: ["$happy", "$unhappy"] } },
          google: { $sum: "$google" },
          direct: { $sum: { $ifNull: ["$direct", 0] } },
        },
      },
    ]),
    Feedback.aggregate([
      { $match: { createdAt: { $gte: monthStart(keys[0]) } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: TZ } }, n: { $sum: 1 } } },
    ]),
    Shop.countDocuments({ status: "active", monthlyPrice: { $gt: 0 } }),
    visitsByDay(`${keys[0]}-01`), // Nearby Deals customers: each phone once a day (lib/visits.js)
  ]);
  const visitsBy = {};
  for (const [day, n] of visits) visitsBy[day.slice(0, 7)] = (visitsBy[day.slice(0, 7)] || 0) + n;
  const weekFrom = addDaysKey(today, -6);
  const visits7 = [...visits].reduce((sum, [day, n]) => (day >= weekFrom && day <= today ? sum + n : sum), 0);
  const firstDay = [...visits.keys()].sort()[0];
  const visitsToday = visits.get(today) || 0;
  // The last week's pace (a new app has fewer than 7 days of history; average over what exists).
  const histDays = firstDay ? Math.min(7, Math.max(1, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${firstDay}T00:00:00Z`)) / 864e5) + 1)) : 1;
  const nearbyPerDay = visits7 / histDays;
  const byMonth = Object.fromEntries(rows.map((r) => [r._id, r]));
  const fbByMonth = Object.fromEntries(fb.map((r) => [r._id, r.n]));
  const months = keys.map((key) => {
    const r = byMonth[key] || { scans: 0, ratings: 0, google: 0, direct: 0 };
    const ratingCalls = Math.round((r.scans + r.ratings + r.google + r.direct + (fbByMonth[key] || 0)) * OVERHEAD);
    const nearbyVisits = visitsBy[key] || 0;
    const calls = ratingCalls + nearbyVisits * NEARBY_CALLS_PER_VISIT;
    return { month: key, visits: Math.max(r.scans, r.ratings), nearbyVisits, calls, requests: requestsOf(nearbyVisits, ratingCalls) };
  });

  const current = months.at(-1);
  const thisMonth = keys.at(-1);
  const dayOfMonth = Number(istDayKey(now).slice(8, 10));
  const daysLeft = daysInMonth(thisMonth) - dayOfMonth;
  const projected = Math.round(current.calls + (recent.callsPerDay + nearbyPerDay * NEARBY_CALLS_PER_VISIT) * daysLeft);
  const percent = setting.limit ? (current.calls / setting.limit) * 100 : 0;
  const projectedPercent = setting.limit ? (projected / setting.limit) * 100 : 0;
  // Requests (every page, file and API call that reaches Vercel's network): the allowance a busy customer app uses up first.
  const monthEnd = `${thisMonth}-${String(daysInMonth(thisMonth)).padStart(2, "0")}`;
  const reqPerDay = requestsOf(nearbyPerDay, recent.callsPerDay);
  const reqProjected = Math.round(current.requests + reqPerDay * daysLeft);
  const reqPercent = setting.reqLimit ? (current.requests / setting.reqLimit) * 100 : 0;
  const reqProjectedPercent = setting.reqLimit ? (reqProjected / setting.reqLimit) * 100 : 0;
  const reqRunOut = runOutDay({ used: current.requests, perDay: reqPerDay, limit: setting.reqLimit, today, monthEnd });
  return {
    ...setting,
    used: current.calls,
    percent,
    level: usageLevel(Math.max(percent, projectedPercent, reqPercent, reqProjectedPercent)),
    reqUsed: current.requests,
    reqPercent,
    reqProjected,
    reqProjectedPercent,
    reqRunOut,
    reqPerDay,
    nearbyVisitsMonth: current.nearbyVisits,
    nearbyVisitsToday: visitsToday,
    nearbyPerDay,
    projected,
    projectedPercent,
    monthEnd,
    callsPerVisit: recent.callsPerVisit,
    visitsPerDay: recent.visitsPerDay,
    capacityPerDay: Math.floor(setting.limit / 30 / recent.callsPerVisit),
    months,
    // The free Hobby plan is for non-commercial use; paying shops make it commercial.
    commercialWarning: setting.plan === "hobby" && payingShops > 0 ? payingShops : 0,
  };
}

const RAW = ["ratings", "scans", "directtaps"];
const GROUPS = [
  { id: "raw", label: "Ratings & visits", hint: "cleaned up after a few months", names: RAW },
  { id: "feedback", label: "Feedback messages", names: ["feedbacks"] },
  { id: "counts", label: "Daily, monthly & all-time counts", hint: "kept forever", names: ["shopdays", "shopmonths", "shoptotals"] },
  { id: "shops", label: "Shops & logins", names: ["shops", "users"] },
];

export async function getMongoUsage(now = new Date()) {
  await connectDB();
  const db = mongoose.connection.db;
  const appName = db.databaseName;
  const [setting, recent] = await Promise.all([getServiceSetting("mongodb"), recentActivity(now)]);

  // Every database on the cluster counts towards the plan's limit.
  let databases;
  try {
    const res = await db.admin().listDatabases();
    databases = res.databases
      .filter((d) => !["admin", "local", "config"].includes(d.name))
      .map((d) => ({ name: d.name, bytes: d.sizeOnDisk || 0 }));
  } catch {
    const s = await db.stats();
    databases = [{ name: appName, bytes: (s.storageSize || 0) + (s.indexSize || 0) }];
  }
  const total = databases.reduce((a, d) => a + d.bytes, 0);
  const app = databases.find((d) => d.name === appName)?.bytes || 0;
  const others = databases.filter((d) => d.name !== appName && d.bytes > 0).sort((a, b) => b.bytes - a.bytes);

  // This app's collections, grouped into plain words.
  const cols = await db.listCollections({}, { nameOnly: true }).toArray();
  const sizes = {};
  const counts = {};
  await Promise.all(
    cols.map(async ({ name }) => {
      try {
        const [s] = await db.collection(name).aggregate([{ $collStats: { storageStats: {} } }]).toArray();
        sizes[name] = (s.storageStats.storageSize || 0) + (s.storageStats.totalIndexSize || 0);
        counts[name] = s.storageStats.count || 0;
      } catch {
        sizes[name] = 0;
      }
    })
  );
  const grouped = new Set(GROUPS.flatMap((g) => g.names));
  const groups = [
    ...GROUPS.map((g) => ({ id: g.id, label: g.label, hint: g.hint, bytes: g.names.reduce((a, n) => a + (sizes[n] || 0), 0) })),
    { id: "other", label: "Other", bytes: Object.entries(sizes).filter(([n]) => !grouped.has(n)).reduce((a, [, b]) => a + b, 0) },
  ];

  // Where this is heading. Raw records older than the cleanup window are
  // deleted, so the app's size levels off instead of growing forever.
  const rawKeep = await getRawKeepSetting();
  const months = rawKeep.months;
  const keepDays = months * 30.4;
  const rawBytes = groups[0].bytes;
  const rawVisits = Math.max(counts.ratings || 0, counts.scans || 0);
  const bytesPerVisit = rawVisits >= 20_000 ? rawBytes / rawVisits : DEFAULT_BYTES_PER_VISIT;
  const fixed = Math.max(0, app - rawBytes);
  const steadyApp = fixed + recent.visitsPerDay * keepDays * bytesPerVisit;
  const limitBytes = setting.limit * 1048576;
  const room = limitBytes - (total - app) - fixed;
  const percent = limitBytes ? (total / limitBytes) * 100 : 0;
  return {
    ...setting,
    used: total,
    percent,
    level: usageLevel(percent),
    app,
    appName,
    others,
    groups,
    keepMonths: months,
    rawKeep,
    visitsPerDay: recent.visitsPerDay,
    steadyApp,
    steadyPercent: limitBytes ? ((total - app + steadyApp) / limitBytes) * 100 : 0,
    capacityPerDay: Math.max(0, Math.floor(room / (keepDays * bytesPerVisit))),
    sampleData: others.filter((d) => d.name.startsWith("sample_")),
  };
}

export const SERVICES_TAG = "services";

// The usage checks are reused for 5 minutes (changing a plan refreshes them).
const cachedUsageAlerts = unstable_cache(() => computeServiceAlerts(), ["service-alerts-v2"], {
  revalidate: 300,
  tags: [SERVICES_TAG],
});

/** Short warnings for the admin home page (empty when all is well). */
export async function getServiceAlerts() {
  const [usage, backup] = await Promise.all([cachedUsageAlerts(), backupAlert()]);
  return backup ? [...usage, backup] : usage;
}

/** Checked fresh every time (one small read), so it clears right after a download. */
async function backupAlert() {
  try {
    await connectDB();
    const doc = await ServiceSetting.findById("mongodb").select("lastBackup lastAuto autoError").lean();
    if (backupStoreReady()) return autoBackupAlert(doc);
    const at = doc?.lastBackup?.at ? new Date(doc.lastBackup.at) : null;
    if (at && Date.now() - at < BACKUP_EVERY_DAYS * 864e5) return null;
    return at ? `No backup for ${Math.floor((Date.now() - at) / 864e5)} days` : "No backup downloaded yet";
  } catch {
    return null;
  }
}

function autoBackupAlert(doc) {
  if (doc?.autoError?.at) return "The automatic backup failed. See Services → Backups";
  const at = doc?.lastAuto?.at ? new Date(doc.lastAuto.at) : null;
  if (!at) return "No automatic backup yet. Press “Back up now” on Services";
  const days = Math.floor((Date.now() - at) / 864e5);
  return days >= 2 ? `No automatic backup for ${days} days` : null;
}

/** The usage warnings as { id, level, text } (see lib/usageCore.js). */
export async function usageAlertList() {
  const [v, m] = await Promise.all([getVercelUsage(), getMongoUsage()]);
  await noteUsagePercent(Math.max(v.reqPercent || 0, v.percent || 0)).catch(() => {}); // economy mode follows the same figure
  return buildAlerts(v, m);
}

async function computeServiceAlerts() {
  try {
    return (await usageAlertList()).map((a) => a.text);
  } catch (err) {
    console.error("[services] alerts failed", err?.message);
    return [];
  }
}

const SENT_ID = "usagealert";

/** Where the outside alert goes and what it last said (never the token or chat id themselves). */
export async function usageAlertStatus() {
  await connectDB();
  const doc = await AppSetting.findById(SENT_ID).select("alertSignature alertAt alertCount").lean();
  return { chatSet: Boolean(adminAlertChat()), botReady: telegramStatus().botReady, lastAt: doc?.alertAt ? new Date(doc.alertAt).toISOString() : null, count: doc?.alertCount || 0 };
}

/**
 * Check the usage and, when there is something new to say, send it to the admin's private Telegram chat. Called by the outside scheduler
 * (/api/cron/usage-alert, every hour or so). Sends only when the state changed since the last message, so it never repeats itself.
 * Returns { alerts, sent, reason? }.
 */
export async function runUsageAlert({ force = false, now = new Date() } = {}) {
  const alerts = await usageAlertList();
  const month = istMonthKey(now);
  await connectDB();
  const last = (await AppSetting.findById(SENT_ID).select("alertSignature").lean())?.alertSignature || "";
  if (!force && !shouldSend(alerts, month, last)) return { alerts, sent: false, reason: alerts.length ? "same as the last message" : "all fine" };
  const chat = adminAlertChat();
  if (!chat) return { alerts, sent: false, reason: "ADMIN_ALERT_CHAT_ID is not set in Vercel" };
  const text = force && !alerts.length ? "✅ Test message from Review Booster: usage alerts are connected. Nothing is wrong right now." : alertMessage(alerts);
  const res = await sendTelegramText({ chat, text });
  if (!res.ok) return { alerts, sent: false, reason: res.error };
  if (!force) await AppSetting.updateOne({ _id: SENT_ID }, { $set: { alertSignature: alertSignature(month, alerts), alertAt: now }, $inc: { alertCount: 1 } }, { upsert: true });
  return { alerts, sent: true };
}
