// The server side of every Nearby Deals count. The app sends what happened on one visit in one request (applyBatch, /api/nearby/beacon); older
// copies of the app send each count to its own address (/api/nearby/tap, visit, ad, react), which goes through the same functions, so a count
// follows the same rules either way. `net` is the network it came from (lib/crowdLimit.js), `d` the app's own random id.
// The single ones return { limited } (too many: seconds to wait), { invalid: true }, or { counted }.
import { createHmac } from "node:crypto";
import { connectDB } from "@/lib/db";
import { addAdCounts, adWho, runningAds } from "@/lib/ads";
import { mayAsk, mayCount, phoneId } from "@/lib/crowdLimit";
import { DAY_MS } from "@/lib/crowdLimitCore";
import { queueCounts } from "@/lib/countQueue";
import { recordTaps } from "@/lib/deals";
import { istToday } from "@/lib/dealsCore";
import { recordReactions, rememberUnlikes } from "@/lib/dealReactions";
import { cleanEvent } from "@/lib/nearbyEventsCore";
import { isCode, KEEP_DAYS } from "@/lib/insightsCore";
import { getOpts } from "@/lib/nearbyOpts";
import { getQueues } from "@/lib/queues";
import { VISIT_KEEP_DAYS } from "@/lib/visits";
import DealVisit from "@/models/DealVisit";
import NearbyDay from "@/models/NearbyDay";
import RateLimit from "@/models/RateLimit";

const idHash = (v) => createHmac("sha256", process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || "dev-secret").update(`visit:${v}`).digest("base64url").slice(0, 22);
// The app's own random id keeps two people on one network apart; without it the network itself stands in.
const whoOf = (d, net) => (phoneId(d) ? `d:${d}` : `ip:${net.key}`);

/** Two servers making the same record at the same instant: the second one finds it there and adds to it. */
const again = (write) =>
  write().catch((e) => {
    if (e?.code !== 11000) throw e;
    return write();
  });

/** Of these, the ones that may still be added today to their own shop, banner or product by this network (so made-up phone ids can't pump one's numbers). */
async function within(net, list, what, thing) {
  const ok = await Promise.all(list.map((x) => mayCount(typeof what === "function" ? what(x) : what, net, thing(x))));
  return list.filter((_, i) => ok[i]);
}

// ---- one kind of count each: [{ ... }] in, how many were counted out ----

/** Shops opened, directions asked for, calls: [{ slug, kind }]. Once per person per day per shop and kind. */
async function countTaps(net, d, taps) {
  const ok = await within(net, taps, (t) => (t.kind === "open" ? "open" : "go"), (t) => `${t.slug.toLowerCase()}:${t.kind}`);
  return ok.length ? recordTaps(ok, whoOf(d, net)) : 0;
}

/** Products liked, un-liked, shared or opened: [{ id, kind }]. */
async function countReactions(net, d, list) {
  const ok = await within(net, list, (r) => (r.kind === "directions" ? "go" : "react"), (r) => `${r.id}:${r.kind}`);
  if (!ok.length) return 0;
  const taken = ok.filter((r) => r.kind === "unlike");
  if (taken.length && (await getQueues()).taps) await rememberUnlikes(taken.map((r) => r.id), whoOf(d, net));
  return recordReactions(ok, whoOf(d, net));
}

/** Banners seen or tapped: [{ id, kind }]. One person counts once a day per banner and kind: one small record per phone per day holds which. */
async function countAds(net, d, list) {
  const running = await runningAds([...new Set(list.map((a) => a.id))]);
  const live = list.filter((a) => running.has(a.id));
  if (!live.length) return 0;
  await connectDB();
  const mark = (a) => `${a.id.toLowerCase()}:${a.kind}`;
  const start = Math.floor(Date.now() / DAY_MS) * DAY_MS;
  const before = await again(() =>
    RateLimit.findOneAndUpdate(
      { _id: `adseen:${adWho(whoOf(d, net))}:${start}` },
      { $addToSet: { seen: { $each: live.map(mark) } }, $setOnInsert: { expiresAt: new Date(start + DAY_MS) } },
      { upsert: true, returnDocument: "before", lean: true }
    )
  );
  const had = new Set(before?.seen || []);
  const fresh = await within(net, live.filter((a) => !had.has(mark(a))), (a) => (a.kind === "click" ? "adClick" : "adView"), (a) => a.id.toLowerCase());
  if (fresh.length) await addAdCounts(fresh);
  return fresh.length;
}

/** A phone opened the app today. Counted once per phone per day; nothing else is kept, and after two days only the day's total is (lib/visits.js). */
async function countVisit(net, d) {
  if (!(await mayCount("visit", net, "all"))) return 0;
  await connectDB();
  const day = istToday();
  await again(() => DealVisit.updateOne({ _id: `${day}:${idHash(d)}` }, { $setOnInsert: { day, createdAt: new Date(), purgeAt: new Date(Date.now() + VISIT_KEEP_DAYS * 86400e3) } }, { upsert: true }));
  return 1;
}

/** What a phone did today, added to the day's totals in one write. No id is kept. Only while the products feed is switched on. */
async function countNotes(net, codes) {
  const list = [...new Set(codes)].filter(isCode);
  if (!list.length || !(await getOpts()).feed || !(await mayCount("note", net, "all"))) return 0;
  await connectDB();
  await again(() => NearbyDay.updateOne({ _id: istToday() }, { $inc: Object.fromEntries(list.map((c) => [`n.${c}`, 1])), $setOnInsert: { purgeAt: new Date(Date.now() + KEEP_DAYS * 86400e3) } }, { upsert: true }));
  return 1;
}

// ---- one request, one count (older copies of the app; a like is still sent at once) ----

const one = async (what, net, d, valid, count) => {
  const rl = mayAsk(what, net, d);
  if (!rl.ok) return { limited: rl.retryAfter };
  if (!valid) return { invalid: true };
  if (Array.isArray(valid) && (await queueCounts({ net, d, events: [valid] })).length === 0) return { counted: true }; // it waits in the queue (when that is switched on)
  return { counted: (await count()) > 0 };
};

/** A customer opened a shop / asked for directions / called. */
export const applyTap = ({ net, slug, kind, d }) => one("tap", net, d, cleanEvent(["t", slug, kind]), () => countTaps(net, d, [{ slug, kind }]));
/** A phone opened the app today. */
export const applyVisit = ({ net, d }) => one("visit", net, d, phoneId(d) && ["v"], () => countVisit(net, d));
/** A customer saw a banner or tapped it. */
export const applyAd = ({ net, id, kind, d }) => one("ad", net, d, cleanEvent(["a", id, kind]), () => countAds(net, d, [{ id, kind }]));
/** A customer liked, un-liked, shared or opened one product. */
export const applyReact = ({ net, id, kind, d }) => one("react", net, d, cleanEvent(["r", id, kind]), () => countReactions(net, d, [{ id: id.toLowerCase(), kind }]));

/**
 * Everything one phone did on one visit (events as parseBeacon gives them), with one trip to the database per kind of count instead of several
 * per event. What is over a limit is skipped quietly. Returns how many were counted. Throws when the database failed on any of them, so the
 * phone keeps the batch and sends it again: they count once a day, so a repeat is harmless. (The day's totals can't tell a repeat, so the phone
 * sends those codes only once, whatever happens: see components/nearbyBeacon.js.)
 */
export async function applyBatch({ net, d, events }) {
  const WHAT = { v: "visit", t: "tap", r: "react", a: "ad" };
  let ok = events.filter((e) => WHAT[e[0]] && (e[0] !== "v" || phoneId(d)) && mayAsk(WHAT[e[0]], net, d).ok);
  const notes = events.filter((e) => e[0] === "n");
  if (notes.length && mayAsk("note", net, d).ok) ok.push(...notes);
  // With the queues switched on they wait together with everybody's (lib/countQueue.js); what the queue doesn't take is saved right here, as ever.
  const asked = ok.length;
  ok = await queueCounts({ net, d, events: ok });
  const waiting = asked - ok.length;
  const pick = (t, make) => ok.filter((e) => e[0] === t).map(make);
  const taps = pick("t", (e) => ({ slug: e[1], kind: e[2] }));
  const reacts = pick("r", (e) => ({ id: e[1], kind: e[2] }));
  const ads = pick("a", (e) => ({ id: e[1], kind: e[2] }));
  const codes = pick("n", (e) => e[1]);
  const jobs = []; // all of them are tried, whatever happens to one
  if (pick("v", (e) => e).length) jobs.push(countVisit(net, d));
  if (taps.length) jobs.push(countTaps(net, d, taps));
  if (reacts.length) jobs.push(countReactions(net, d, reacts));
  if (ads.length) jobs.push(countAds(net, d, ads));
  if (codes.length) jobs.push(countNotes(net, codes));
  const done = await Promise.allSettled(jobs);
  const failed = done.find((r) => r.status === "rejected");
  if (failed) throw failed.reason;
  return done.reduce((sum, r) => sum + r.value, waiting);
}
