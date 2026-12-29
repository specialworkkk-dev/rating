import { createHash } from "node:crypto";
import webpush from "web-push";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { pushConfigured, vapidStatus } from "@/lib/offers";
import { buildMessage, buildReminder, CARRY_ON_MS, DAILY_CAP, LOCATION_FRESH_DAYS, PUSH_SLOTS, PUSH_TOPICS, pickForSlot, reminderAction, slotById, whyNoPick } from "@/lib/nearbyPushCore";
import { endJob, jobsWork, noteOff, noteRun, saveWork, takeJob } from "@/lib/pushRuns";
import { shopsForPush } from "@/lib/pushShops";
import Deal from "@/models/Deal";
import NearbyPush from "@/models/NearbyPush";
import NearbyRemind from "@/models/NearbyRemind";
import Shop from "@/models/Shop";

const CONCURRENCY = 100; // messages on their way at the same time
const TTL_SECONDS = 6 * 3600; // a phone that is off still gets a meal-time message for a few hours, not the next day
const BUDGET_MS = 265_000; // stop well before the 300 s limit of the two routes; the next call carries on with the phones not yet handled
const PAGE = 2000; // phones read at a time
const DRY_LIMIT = 8000; // a trial run only looks at this many
const WRITE_BATCH = 200;
const KEEP_DAYS = 120;

const hash32 = (v) => createHash("sha256").update(v).digest("base64url").slice(0, 32);
export const pushId = (endpoint) => hash32(endpoint);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Do `fn` for each item that `next()` hands out (null: no more), `n` at a time, starting nothing after `stopAt()`. */
async function eachLimited(next, n, fn, stopAt) {
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (Date.now() < stopAt()) {
        const item = await next();
        if (!item) return;
        await fn(item);
      }
    })
  );
}

async function send(sub, message, { dry }) {
  if (dry) return { ok: true };
  const options = { TTL: TTL_SECONDS, urgency: "normal", timeout: 8000, topic: String(message.tag || "").slice(0, 32).replace(/[^A-Za-z0-9_-]/g, "") || undefined };
  for (let again = false; ; again = true) {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(message), options);
      return { ok: true };
    } catch (err) {
      // A line that was kept open and closed by the other side in the meantime: once more on a new one. (The same tag: a phone never shows two.)
      if (!again && (err?.code === "ECONNRESET" || err?.code === "EPIPE")) continue;
      return { ok: false, gone: err?.statusCode === 404 || err?.statusCode === 410 };
    }
  }
}

/** The notification keys: null when they work, else what to write down. (This also hands the keys to the sender, so it comes before any message.) */
function keysOff() {
  if (!pushConfigured()) return { status: "off", reason: "VAPID keys missing" };
  const keys = vapidStatus();
  return keys.status === "ok" ? null : { status: "off", reason: keys.status };
}

const NOTHING = () => ({ checked: 0, sent: 0, nothingNear: 0, why: { noShop: 0, closed: 0, noDeal: 0 }, capped: 0, removed: 0, failed: 0 });

/** Is this what an earlier call of today left unfinished (and not too long ago)? */
const isOpen = (w, now) => w?.day === istToday(now) && w.state === "open" && now - new Date(w.startedAt) < CARRY_ON_MS;

/**
 * Send one time-of-day notification ("morning", "lunch", ...) to every phone that asked for it and has a shop with a matching deal near it.
 *
 * Safe to call again for the same slot: a phone already handled today is skipped, a call while another is at it does nothing ("busy"), and when
 * there are more phones than one call can reach, the next call (or the reminders job, runDue) goes on where this one stopped.
 * The phones are gone through in the order of their ids, each day from another point on, so it is never always the same ones that come last.
 * `dry`: work out who would get what, send nothing, change nothing. `stopAt`: when to stop.
 * `carryOn`: only go on with unfinished work; null when there is none (any more).
 */
export async function runSlot(slotId, { now = new Date(), dry = false, stopAt = Date.now() + BUDGET_MS, carryOn = false } = {}) {
  const slot = slotById(slotId);
  if (!slot) return { error: "Unknown slot" };
  const off = dry ? null : keysOff();
  if (off) return noteOff(slot.id, off, dry);
  await connectDB();
  const job = dry ? null : await takeJob(slot.id);
  if (!dry && !job) return { slot: slot.id, status: "busy" };
  try {
    // Looked at again under the lock: the slot's own call may have finished in the meantime, and an empty run would write zeros over its numbers.
    if (carryOn && !isOpen(job?.work, now)) return null;
    return await sendSlot(slot, job, { now, dry, stopAt });
  } finally {
    if (job) await endJob(slot.id, job.id).catch(() => {});
  }
}

async function sendSlot(slot, job, { now, dry, stopAt }) {
  const today = istToday(now);
  const key = `${today}:${slot.id}`;
  const topic = PUSH_TOPICS.find((t) => t.id === slot.topic);
  const began = Date.now();
  const clock = () => new Date(now.getTime() + (Date.now() - began)); // a long run must not recommend a shop that has closed meanwhile
  const waiting = { topics: slot.topic, locAt: { $gte: new Date(now.getTime() - LOCATION_FRESH_DAYS * 86400e3) }, "loc.lat": { $exists: true }, done: { $ne: key } };

  // Where to begin: with what an earlier call of today left, or afresh. Three rounds: from today's starting point to the last id, from the first id
  // up to that point, and once more over everything for the phones that could not be reached the first time (the others are marked by then).
  const old = job?.work;
  const goOn = old?.day === today && old.state === "open";
  const w = goOn ? { startedAt: old.startedAt, from: old.from, round: old.round, at: old.at || "" } : { startedAt: now, from: dry ? "" : hash32(key), round: 0, at: "" };
  const out = { ...NOTHING(), ...(goOn ? old.totals : {}) };
  if (!w.at && w.round === 0) w.at = w.from;
  let again = goOn && w.round === 2; // the last call stopped in (or just before) the third round: do it from its beginning, the phones reached are marked
  if (again) w.at = "";
  const plan = dry ? [] : undefined;
  const save = (state) => (job ? saveWork(slot.id, job.id, { day: today, state, startedAt: w.startedAt, from: w.from, round: w.round, at: w.at, totals: { ...out } }) : null);
  await save("open");

  // "Handled today" marks are written in batches (one round trip per 200 phones, not one per phone). Each adds to what is stored, so another slot's mark is never lost.
  let marks = [];
  let gone = [];
  let trouble = 0;
  let stop = stopAt;
  const flush = async (force) => {
    if (dry || (!force && marks.length < WRITE_BATCH && gone.length < WRITE_BATCH)) return;
    const [m, g] = [marks, gone];
    [marks, gone] = [[], []];
    const sameDay = { $eq: ["$day", today] };
    try {
      if (m.length)
        await NearbyPush.bulkWrite(
          m.map(({ id, sent }) => ({
            updateOne: {
              filter: { _id: id },
              update: [{ $set: { day: today, done: { $cond: [sameDay, { $setUnion: [{ $ifNull: ["$done", []] }, [key]] }, [key]] }, sent: { $add: [{ $cond: [sameDay, { $ifNull: ["$sent", 0] }, 0] }, sent] } } }],
            },
          })),
          { ordered: false }
        );
      if (g.length) await NearbyPush.deleteMany({ _id: { $in: g } });
      trouble = 0;
    } catch (e) {
      console.error("[nearby-push] could not write the marks:", e?.message);
      marks.push(...m); // (a mark written twice counts the message twice at worst; one not written would send it twice)
      gone.push(...g);
      if (++trouble >= 3) stop = 0; // no marks, no more messages: the next call goes on from here
      else await sleep(500);
    }
  };

  const flushAll = async () => {
    for (let i = 0; i < 4 && (marks.length || gone.length); i++) await flush(true);
    return !marks.length && !gone.length;
  };

  const around = shopsForPush(topic.category);
  const one = async (sub) => {
    let shops;
    const at = clock();
    try {
      shops = await around(sub.loc, at);
    } catch (e) {
      if (out.failed < 5) console.error("[nearby-push] could not load the shops around a phone:", e?.message);
      return void (out.failed += 1); // leave this phone for the next round instead of marking the slot done
    }
    let sentNow = 0;
    if ((sub.day === today ? sub.sent || 0 : 0) >= DAILY_CAP) out.capped += 1;
    else {
      const pick = pickForSlot({ shops: shops.open, at: sub.loc, category: topic.category, seed: `${sub._id}:${key}`, now: at });
      if (!pick) {
        out.nothingNear += 1;
        out.why[whyNoPick({ shops: shops.near, at: sub.loc, category: topic.category, now: at })] += 1;
      } else {
        const message = buildMessage({ lang: sub.lang, slot, pick, day: today });
        if (dry) plan.push({ sub: String(sub._id).slice(0, 6), lang: sub.lang, ...message });
        const r = await send(sub, message, { dry });
        if (r.gone) {
          out.removed += 1;
          return void gone.push(sub._id);
        }
        if (!r.ok) return void (out.failed += 1); // a temporary failure: not marked done, so the next round tries again
        out.sent += 1;
        sentNow = 1;
      }
    }
    if (!dry) marks.push({ id: sub._id, sent: sentNow });
  };

  let read = 0;
  let ended = false; // every round is over
  for (; Date.now() < stop; w.round += 1, w.at = "") {
    if (w.round > 2 || (w.round === 2 && ((!out.failed && !again) || dry))) {
      ended = true;
      break;
    }
    if (w.round === 2) {
      // This round tells the phones that were reached from the others by their marks: without every mark written, it would send to them twice.
      if (!(await flushAll())) break;
      await sleep(2000);
      out.failed = 0; // counted again for the ones that still can't be reached
      again = false;
    }
    // Phones come in pages, the next one being read while the last is still being sent to: the messages never wait for the database.
    const pages = []; // { last: its last id, left: phones not finished }
    let queue = [];
    let last = w.at;
    let more = true;
    let loading = null;
    const load = () =>
      (loading ||= (async () => {
        const range = { ...(last ? { $gt: last } : {}), ...(w.round === 1 && w.from ? { $lte: w.from } : {}) };
        const ask = async () => NearbyPush.find({ ...waiting, ...(Object.keys(range).length ? { _id: range } : {}) }).select("endpoint keys lang loc day sent").sort({ _id: 1 }).hint({ _id: 1 }).limit(PAGE).lean();
        let list = w.round === 1 && !w.from ? [] : null;
        for (let i = 0; !list; i++) {
          list = await ask().catch((e) => console.error("[nearby-push] could not read the next phones:", e?.message));
          if (list) break;
          if (i === 2) return void (stop = 0); // the database doesn't answer: finish what is on its way; the next call goes on from here
          await sleep(1000);
        }
        read += list.length;
        more = list.length === PAGE && !(dry && read >= DRY_LIMIT);
        if (!list.length) return;
        last = list[list.length - 1]._id;
        const page = { last, left: list.length };
        pages.push(page);
        queue = queue.concat(list.map((sub) => ({ sub, page })));
      })().finally(() => (loading = null)));
    const next = async () => {
      while (!queue.length && (more || loading) && Date.now() < stop) await load();
      if (more && queue.length < PAGE / 2) load();
      return queue.shift() || null;
    };
    let started = w.at;
    let saved = Date.now();
    await eachLimited(
      next,
      CONCURRENCY,
      async ({ sub, page }) => {
        started = sub._id;
        if (w.round < 2) out.checked += 1;
        await one(sub).catch((e) => {
          out.failed += 1;
          console.error("[nearby-push] a phone was skipped:", e?.message);
        });
        page.left -= 1;
        await flush();
        while (pages.length && pages[0].left === 0) w.at = pages.shift().last; // everything up to here is finished
        if (Date.now() - saved > 5000) {
          saved = Date.now();
          await flush(true);
          await save("open")?.catch(() => {}); // cut off from outside, the next call starts from about here
        }
      },
      () => stop
    );
    if (queue.length || more) {
      w.at = started; // time is up: all that were started are finished
      break;
    }
  }
  await flushAll();

  // The work of this slot is over when every round is done and nobody is left who could not be reached.
  const finished = dry || (ended && !out.failed);
  w.round = Math.min(w.round, 2); // (still some that failed: the next call tries just those again)
  await save(finished ? "done" : "open")?.catch(() => {});
  const { checked, ...rest } = out;
  let remaining = 0;
  if (!dry && !ended) {
    const left = await NearbyPush.countDocuments(waiting).maxTimeMS(8000).catch(() => null);
    remaining = left === null ? 1 : Math.max(0, left - out.failed); // (when even counting takes too long: at least one)
  }
  const candidates = checked + (w.round < 2 ? remaining : 0); // (in the third round every phone was counted before)
  const result = { slot: slot.id, candidates, ...rest, plan, remaining };
  if (!dry) await noteRun(slot.id, { ...result, startedAt: w.startedAt });
  return result;
}

/** What the outside scheduler asks for every 15 to 30 minutes: the reminders that are due, then whatever an unfinished slot of today still has to send. */
export async function runDue({ now = new Date(), dry = false } = {}) {
  const stopAt = Date.now() + BUDGET_MS;
  if (dry) return runReminders({ now, dry, stopAt });
  const work = await jobsWork().catch(() => ({}));
  const unfinished = PUSH_SLOTS.filter((s) => isOpen(work[s.id], now));
  const out = await runReminders({ now, stopAt: unfinished.length ? Math.min(stopAt, Date.now() + 90_000) : stopAt });
  for (const s of unfinished) {
    if (out.status === "off" || Date.now() > stopAt - 5000) break;
    // What happens here must never spoil the reminders' own answer.
    const r = await runSlot(s.id, { now: new Date(), stopAt, carryOn: true }).catch((e) => ({ slot: s.id, status: "failed", reason: String(e?.message || e).slice(0, 200) }));
    if (r) (out.carriedOn ||= []).push(r);
  }
  return out;
}

/** Send the "Remind me" notifications that are due. */
export async function runReminders({ now = new Date(), dry = false, stopAt = Date.now() + BUDGET_MS } = {}) {
  const off = dry ? null : keysOff();
  if (off) return noteOff("remind", off, dry);
  await connectDB();
  const job = dry ? null : await takeJob("remind");
  if (!dry && !job) return { status: "busy" };
  try {
    const out = { due: 0, sent: 0, skipped: 0, removed: 0, failed: 0, plan: dry ? [] : undefined };
    const missed = new Set(); // could not be reached in this call: the next one tries them again
    while (Date.now() < stopAt) {
      // The handled ones are marked (or moved), so asking again gives the next ones.
      const due = await NearbyRemind.find({ sentAt: { $exists: false }, notifyAt: { $lte: now }, ...(missed.size ? { _id: { $nin: [...missed] } } : {}) }).sort({ notifyAt: 1 }).limit(PAGE).lean();
      if (!due.length) break;
      await remind(due, out, missed, { now, dry, stopAt });
      if (dry || due.length < PAGE || missed.size > 5000) break;
    }
    if (!dry) await noteRun("remind", out);
    return out;
  } finally {
    if (job) await endJob("remind", job.id).catch(() => {});
  }
}

async function remind(due, out, missed, { now, dry, stopAt }) {
  const deals = new Map((await Deal.find({ _id: { $in: due.map((r) => r.dealId) } }).select("name imageUrl shopId endsAt hidden percent newPrice oldPrice").lean()).map((d) => [String(d._id), d]));
  const shops = new Map((await Shop.find({ _id: { $in: [...new Set([...deals.values()].map((d) => d.shopId))] } }).select("name slug logoUrl dealsLocation").lean()).map((s) => [String(s._id), s]));
  const subs = new Map((await NearbyPush.find({ _id: { $in: [...new Set(due.map((r) => r.pushId))] } }).lean()).map((s) => [String(s._id), s]));
  const mark = (r) => (dry ? null : NearbyRemind.updateOne({ _id: r._id }, { $set: { sentAt: new Date() } }));
  const one = async (r) => {
    out.due += 1;
    const deal = deals.get(String(r.dealId));
    const sub = subs.get(r.pushId);
    const shop = deal && shops.get(String(deal.shopId));
    // Gone, hidden, already over, or the phone has forgotten us: nothing to say.
    if (!deal || deal.hidden || deal.endsAt < now || !sub || !shop) {
      out.skipped += 1;
      return void (await mark(r));
    }
    const action = reminderAction(deal.endsAt, now);
    if (action !== "send") {
      // Kept longer by the owner since the customer asked: remind on the new last day (or drop it if that is too soon / too late).
      if (action === "skip") out.skipped += 1;
      else {
        out.moved = (out.moved || 0) + 1;
        if (!dry) await NearbyRemind.updateOne({ _id: r._id }, { $set: { notifyAt: action.at } });
        return;
      }
      return void (await mark(r));
    }
    const message = buildReminder({ lang: sub.lang, deal: { id: String(deal._id), name: deal.name, imageUrl: deal.imageUrl, percent: deal.percent, newPrice: deal.newPrice, oldPrice: deal.oldPrice }, shop: { name: shop.name, slug: shop.slug, logoUrl: shop.logoUrl, lat: shop.dealsLocation?.lat, lng: shop.dealsLocation?.lng } });
    if (dry) out.plan.push({ sub: String(sub._id).slice(0, 6), ...message });
    const res = await send(sub, message, { dry });
    if (res.ok) {
      out.sent += 1;
      await mark(r);
    } else if (res.gone) {
      out.removed += 1;
      if (!dry) await NearbyPush.deleteOne({ _id: sub._id });
      await mark(r);
    } else {
      out.failed += 1;
      missed.add(r._id);
    }
  };
  let i = 0;
  await eachLimited(
    async () => due[i++],
    CONCURRENCY,
    (r) =>
      one(r).catch((e) => {
        missed.add(r._id); // one that goes wrong must not stop the others
        console.error("[nearby-remind] a reminder was skipped:", e?.message);
      }),
    () => stopAt
  );
}

export const KEEP_MS = KEEP_DAYS * 86400e3;
