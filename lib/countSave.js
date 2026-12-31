// Saving a group of waiting counts (lib/countQueue.js) in the database: the same rules as lib/nearbyEvents.js (once per person per day, limits per
// network), but for hundreds of phones with a handful of writes. A group can be saved again after a stop halfway without counting anything twice.
import { createHmac } from "node:crypto";
import { adWho, runningAds } from "@/lib/ads";
import { addOnce, bulkUpsert } from "@/lib/bulk";
import { connectDB } from "@/lib/db";
import { mayCount, phoneId } from "@/lib/crowdLimit";
import { DAY_MS } from "@/lib/crowdLimitCore";
import { saveReactions } from "@/lib/dealReactions";
import { saveTaps } from "@/lib/deals";
import { istToday } from "@/lib/dealsCore";
import { isCode, KEEP_DAYS } from "@/lib/insightsCore";
import { cleanEvent } from "@/lib/nearbyEventsCore";
import { getOpts } from "@/lib/nearbyOpts";
import { VISIT_KEEP_DAYS } from "@/lib/visits";
import AdStat from "@/models/AdStat";
import DealVisit from "@/models/DealVisit";
import NearbyDay from "@/models/NearbyDay";
import RateLimit from "@/models/RateLimit";

/** The keyed hash of a phone's random id that a day's visit is counted by. */
export const visitHash = (v) => createHmac("sha256", process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || "dev-secret").update(`visit:${v}`).digest("base64url").slice(0, 22);

async function allowed(rows, what, thing) {
  const ok = await Promise.all(rows.map((r) => mayCount(what(r), r.net, thing(r))));
  return rows.filter((_, i) => ok[i]);
}
const dayOf = (at) => istToday(new Date(at));

/** Waiting entries [{ i: network, s: shared, d: phone, t: when, e: events }] → one row per event. Anything unreadable is left out. */
export function rowsOf(entries) {
  const rows = [];
  for (const x of entries) {
    if (!x || typeof x.i !== "string" || !Array.isArray(x.e) || !Number.isFinite(x.t)) continue;
    const d = phoneId(x.d);
    const base = { net: { key: x.i, shared: Boolean(x.s) }, d, who: d ? `d:${d}` : `ip:${x.i}`, at: x.t };
    for (const raw of x.e) {
      const e = cleanEvent(raw);
      if (e) rows.push({ ...base, type: e[0], id: e[1], kind: e[2] });
    }
  }
  return rows;
}

/** Banners: one person counts once a day per banner and kind. The day's numbers go in first (once per group), then who was counted. */
async function saveAds(rows, batch) {
  const running = await runningAds([...new Set(rows.map((r) => r.id))]);
  const start = (at) => Math.floor(at / DAY_MS) * DAY_MS;
  const live = rows.filter((r) => running.has(r.id)).map((r) => ({ ...r, id: r.id.toLowerCase(), seenId: `adseen:${adWho(r.who)}:${start(r.at)}`, mark: `${r.id.toLowerCase()}:${r.kind}` }));
  if (!live.length) return 0;
  const had = new Map((await RateLimit.find({ _id: { $in: [...new Set(live.map((r) => r.seenId))] } }).select("seen").lean()).map((x) => [x._id, new Set(x.seen || [])]));
  const isNew = live.filter((r) => {
    if (!had.has(r.seenId)) had.set(r.seenId, new Set());
    const s = had.get(r.seenId);
    return !s.has(r.mark) && Boolean(s.add(r.mark));
  });
  const fresh = await allowed(isNew, (r) => (r.kind === "click" ? "adClick" : "adView"), (r) => r.id);
  const stats = new Map();
  for (const r of fresh) {
    const day = dayOf(r.at);
    const id = `${r.id}:${day}`;
    if (!stats.has(id)) stats.set(id, { id, inc: {}, first: { adId: r.id, day } });
    const { inc } = stats.get(id);
    const f = r.kind === "click" ? "clicks" : "views";
    inc[f] = (inc[f] || 0) + 1;
  }
  await addOnce(AdStat, [...stats.values()], batch);
  const seen = new Map();
  for (const r of isNew) seen.has(r.seenId) ? seen.get(r.seenId).marks.push(r.mark) : seen.set(r.seenId, { marks: [r.mark], until: new Date(start(r.at) + DAY_MS) });
  await bulkUpsert(RateLimit, [...seen].map(([_id, s]) => ({ updateOne: { filter: { _id }, update: { $addToSet: { seen: { $each: s.marks } }, $setOnInsert: { expiresAt: s.until } }, upsert: true } })));
  return fresh.length;
}

/** What phones did on a day, as totals. */
async function saveNotes(rows, batch) {
  if (!(await getOpts()).feed) return 0;
  const phones = new Map(); // one request of one phone counts each code once
  for (const r of rows) if (isCode(r.id)) phones.set(`${r.who}|${r.at}|${r.id}`, r);
  const first = new Map();
  for (const r of phones.values()) first.set(`${r.who}|${r.at}`, r);
  const ok = new Set((await allowed([...first.values()], () => "note", () => "all")).map((r) => `${r.who}|${r.at}`));
  const days = new Map();
  for (const r of phones.values()) {
    if (!ok.has(`${r.who}|${r.at}`)) continue;
    const day = dayOf(r.at);
    if (!days.has(day)) days.set(day, { id: day, inc: {}, first: { purgeAt: new Date(r.at + KEEP_DAYS * 86400e3) } });
    const { inc } = days.get(day);
    inc[`n.${r.id}`] = (inc[`n.${r.id}`] || 0) + 1;
  }
  await addOnce(NearbyDay, [...days.values()], batch);
  return phones.size;
}

/** `countVisits`: with the visits queue on, takes [[day, hash], ...] and counts them in Redis; else each is a small record. */
async function saveVisits(rows, countVisits) {
  const ok = await allowed(rows.filter((r) => r.d), () => "visit", () => "all");
  if (!ok.length) return 0;
  if (countVisits) await countVisits(ok.map((r) => [dayOf(r.at), visitHash(r.d)]));
  else await bulkUpsert(DealVisit, ok.map((r) => ({ updateOne: { filter: { _id: `${dayOf(r.at)}:${visitHash(r.d)}` }, update: { $setOnInsert: { day: dayOf(r.at), createdAt: new Date(r.at), purgeAt: new Date(r.at + VISIT_KEEP_DAYS * 86400e3) } }, upsert: true } })));
  return ok.length;
}

/** Save one group. `batch`: its name, the same when it is tried again. Returns how many counts it held. Throws when any part could not be saved. */
export async function saveBatch(entries, batch, { countVisits = null } = {}) {
  await connectDB();
  const rows = rowsOf(entries);
  const of = (t) => rows.filter((r) => r.type === t);
  const [v, t, r, a, n] = ["v", "t", "r", "a", "n"].map(of);
  // (cleanEvent puts the shop of a tap, the product of a reaction, the banner and the code all in the second place: `id`)
  const jobs = [
    v.length && saveVisits(v, countVisits),
    t.length && allowed(t, (x) => (x.kind === "open" ? "open" : "go"), (x) => `${x.id.toLowerCase()}:${x.kind}`).then((ok) => saveTaps(ok.map((x) => ({ slug: x.id, kind: x.kind, who: x.who, at: x.at })))),
    r.length && allowed(r, (x) => (x.kind === "directions" ? "go" : "react"), (x) => `${x.id}:${x.kind}`).then((ok) => saveReactions(ok, batch)),
    a.length && saveAds(a, batch),
    n.length && saveNotes(n, batch),
  ].filter(Boolean);
  const done = await Promise.allSettled(jobs);
  const failed = done.find((x) => x.status === "rejected");
  if (failed) throw failed.reason;
  return rows.length;
}
