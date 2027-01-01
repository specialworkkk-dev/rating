// What a backup contains. Shared by the download route and scripts/restore.mjs.
// Relative-import safe (no "@/").

/** Collections in every backup: shops, logins, feedback, figures, settings. */
export const ESSENTIAL = [
  "shops",
  "users",
  "feedbacks",
  "shoptotals",
  "shopdays",
  "shopmonths",
  "servicesettings",
  "appsettings",
  "tokenburns",
  // Offers (premium)
  "followers",
  "offers",
  "offerusages",
  "whatsappoptins",
  // Shop page (menu and info), Spin & Win prize codes, link taps, and the coin page
  "shoppages",
  "wheelspins",
  // Nearby Deals: the products on discount
  "deals",
  "dealsaccesses", // the "products only" password links (scrambled passwords)
  "dealvisitdays", // customers per day, once the one-per-phone records are gone
  "deallistings", // what each shop listed and at what price: the monthly bill is worked out from this
  "shoppayments", // what the shops on a fixed monthly price paid
  "boosts", // paid boosts and what was paid for them
  "adcampaigns", // the banners, and how often each was seen
  "adstats",
  "dealstats", // figures per product and per day, without persons
  "nearbydays",
  "nearbypushes", // phones that asked for notifications: they can't be asked again
  "nearbyreminds",
  "linkstats",
  "coinposts",
  "coininterests",
];
/** Raw records (kept ~3 months), only in a full backup. */
export const RAW = ["ratings", "scans", "directtaps", "dealtaps", "dealreactions"];
/** Never in a backup: worth nothing after a few hours or days. A test checks that every collection is in one of the three lists. */
export const LEFT_OUT = ["ratelimits", "ticketuses", "pushgroups", "errorlogs", "dealvisits", "customerreports"];

export const collectionsFor = (type) => (type === "full" ? [...ESSENTIAL, ...RAW] : ESSENTIAL);

// ---- The automatic backup: names of the stored files, and which ones stay ----

const KEY_RE = /^backups\/(\d{4}-\d{2}-\d{2})-(\d{4})-(essential|full)-[a-f0-9]{24}\.ndjson\.gz$/;
/** "backups/2027-01-05-0432-full-<random>.ndjson.gz" (India time). The random part: a file can't be guessed, whatever the bucket's settings are. */
export const backupKey = (now, type, random) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(now).map((x) => [x.type, x.value]));
  return `backups/${p.year}-${p.month}-${p.day}-${p.hour}${p.minute}-${type}-${random}.ndjson.gz`;
};
export const parseBackupKey = (key) => {
  const m = typeof key === "string" && KEY_RE.exec(key);
  return m ? { key, day: m[1], time: m[2], type: m[3] } : null;
};

export const KEEP_DAYS = 7;
export const KEEP_WEEKS = 4;
const weekOf = (day) => Math.floor((Date.parse(`${day}T00:00:00Z`) / 864e5 + 3) / 7); // Monday to Sunday

/**
 * The stored files that may go: all but the newest of each of the last 7 days that have one, and the first of each of the 4 weeks before that.
 * Counted in backups, not in days: when backups stop, the old ones stay. A file with another name is never touched.
 */
export function oldBackups(keys) {
  const all = keys.map(parseBackupKey).filter(Boolean).sort((a, b) => (a.key < b.key ? 1 : -1));
  const days = [...new Map([...all].reverse().map((f) => [f.day, f])).values()].reverse(); // newest first, one a day
  const keep = new Set(days.slice(0, KEEP_DAYS).map((f) => f.key));
  const weeks = new Map(); // (later in the list = earlier in the week, so the first day of a week wins)
  for (const f of days.slice(KEEP_DAYS)) weeks.set(weekOf(f.day), f.key);
  [...weeks.values()].slice(0, KEEP_WEEKS).forEach((k) => keep.add(k));
  return all.filter((f) => !keep.has(f.key)).map((f) => f.key);
}

/** Does the database look emptied since the last backup? Then no old file may go. */
export const looksEmptied = (before, now) => before >= 4 && now < before / 2;

/** "340 KB", "12.4 MB". */
export const fileSize = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
