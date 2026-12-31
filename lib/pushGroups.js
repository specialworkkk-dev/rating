// The notification queue (Admin → Services → Queues, off until switched on). A time of day is cut into groups of about 2,000 phones, kept in the
// database (models/PushGroup.js), and up to 20 workers, each a call of its own (/api/cron/push-worker), send them at the same time. A group that
// failed, or whose worker stopped, is taken again; phones already handled carry a mark and are skipped. (A worker cut off in the middle can leave its
// last few seconds without marks: those phones may get the message again, and it replaces the first one on the screen, as it carries the same tag.)
import { randomUUID } from "node:crypto";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { CARRY_ON_MS, PUSH_SLOTS, PUSH_TOPICS, slotById } from "@/lib/nearbyPushCore";
import { cutGroups, GROUP_PHONES, handled, inGroup, MAX_TRIES, MAX_WORKERS, sumTotals } from "@/lib/pushGroupsCore";
import { CONCURRENCY, eachLimited, hash32, keysOff, NOTHING, PAGE, phoneSender, sleep, waitingPhones } from "@/lib/pushPhones";
import { endJob, handOver, noteRun, saveWork, takeJob } from "@/lib/pushRuns";
import { shopsForPush } from "@/lib/pushShops";
import { getQueues } from "@/lib/queues";
import NearbyPush from "@/models/NearbyPush";
import PushGroup from "@/models/PushGroup";

const LEASE_MS = 90_000; // a worker says "still at it" every few seconds; after this long without it the group is free again
const BEAT_MS = 5_000;
const AGAIN_MS = 30_000; // a group with phones that could not be reached waits this long
const ROOM_MS = 15_000; // a worker takes no new group with less time than this left
const KEEP_MS = 2 * 86400e3;

const groupsOf = (run) => ({ _id: { $gte: `${run}:`, $lt: `${run};` } }); // (";" comes right after ":")
const MAX_TAKES = 6; // a group that stops its worker every time is left alone in the end
const open = { state: { $in: ["waiting", "working"] }, tries: { $lt: MAX_TAKES } };
const free = (now) => ({ tries: { $lt: MAX_TAKES }, $or: [{ state: "waiting", notBefore: { $lte: now } }, { state: "working", until: { $lt: now } }] });
const parseRun = (run) => ({ today: String(run).slice(0, 10), slot: slotById(String(run).slice(11)) });
const isLate = (plan, now) => now - plan.startedAt > CARRY_ON_MS; // "lunch near you" makes no sense later

/** A time of day begins: cut it into groups, start the workers, and work along with them. Calling it again carries on. */
export async function startGroups(slot, { now = new Date(), stopAt, origin = "" }) {
  const today = istToday(now);
  const run = `${today}:${slot.id}`;
  const job = await takeJob(slot.id); // the same lock as the other way of sending: the two never work at the same time
  if (!job) return { slot: slot.id, status: "busy" };
  try {
    if (!(await PushGroup.exists({ _id: run }))) {
      await PushGroup.deleteMany(groupsOf(run)); // left by a plan that was not finished; nobody has worked on it
      const phones = await NearbyPush.estimatedDocumentCount();
      const purgeAt = new Date(now.getTime() + KEEP_MS);
      const groups = cutGroups(phones);
      await PushGroup.insertMany(groups.map((g, i) => ({ _id: `${run}:${String(i).padStart(4, "0")}`, state: "waiting", ...g, notBefore: now, tries: 0, purgeAt })));
      await PushGroup.create({ _id: run, state: "plan", groups: groups.length, phones, startedAt: now, purgeAt });
    } else await PushGroup.updateMany({ ...groupsOf(run), state: "dropped" }, { $set: { state: "waiting", notBefore: now } });
    await saveWork(slot.id, job.id, { day: today, state: "done" }); // nothing is left for the other way
  } finally {
    await endJob(slot.id, job.id).catch(() => {});
  }
  await startWorkers(run, origin, 1); // this call is one of them
  await workGroups(run, { stopAt });
  // This call stays until all groups are done, for the ones that have to be tried again and the ones whose worker stopped.
  while (Date.now() < stopAt - ROOM_MS && (await getQueues()).push && (await PushGroup.exists({ ...groupsOf(run), ...open }))) {
    await sleep(3000);
    await workGroups(run, { stopAt });
  }
  return noteGroups(run);
}

/** Go on with the times of day of today that still have groups to send. Called every minute, and by the reminders job. */
export async function resumeGroups({ now = new Date(), stopAt, origin = "" } = {}) {
  await connectDB();
  if (!(await getQueues({ fresh: true })).push) return [];
  const today = istToday(now);
  const plans = await PushGroup.find({ _id: { $in: PUSH_SLOTS.map((s) => `${today}:${s.id}`) } }).lean();
  const out = [];
  for (const p of plans) {
    if (isLate(p, now) || !(await PushGroup.exists({ ...groupsOf(p._id), ...free(now) }))) continue;
    if (keysOff()) break;
    await startWorkers(p._id, origin, 1);
    await workGroups(p._id, { stopAt });
    out.push(await noteGroups(p._id));
  }
  return out;
}

/** Call the app itself, once per worker that is still useful. When that doesn't work, whoever called carries on alone. */
async function startWorkers(run, origin, here) {
  if (!origin || !process.env.CRON_SECRET) return;
  const now = new Date();
  const [ready, busy] = await Promise.all([PushGroup.countDocuments({ ...groupsOf(run), ...free(now) }), PushGroup.countDocuments({ ...groupsOf(run), state: "working", until: { $gte: now } })]);
  const n = Math.min(ready, MAX_WORKERS - busy) - here;
  const call = async () => {
    const res = await fetch(`${origin}/api/cron/push-worker?run=${encodeURIComponent(run)}`, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` }, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(10_000) });
    if (res.status !== 202) throw new Error(`answer ${res.status}`);
  };
  const done = await Promise.allSettled(Array.from({ length: Math.max(0, n) }, call));
  const failed = done.find((r) => r.status === "rejected");
  if (failed) console.error("[nearby-push] a notification worker could not be started:", failed.reason?.message);
}

/** One worker: take a group, send it, take the next, until there is none or the time is up. Returns how many groups it did. */
export async function workGroups(run, { stopAt }) {
  const { today, slot } = parseRun(run);
  if (!slot || keysOff()) return 0;
  await connectDB();
  const plan = await PushGroup.findById(run).lean();
  if (!plan) return 0;
  const topic = PUSH_TOPICS.find((t) => t.id === slot.topic);
  const around = shopsForPush(topic.category); // read once, used for all its groups
  let n = 0;
  while (Date.now() < stopAt - ROOM_MS && !isLate(plan, Date.now()) && (await getQueues()).push) {
    const now = new Date();
    const lock = randomUUID();
    const g = await PushGroup.findOneAndUpdate({ ...groupsOf(run), ...free(now) }, { $set: { state: "working", lock, until: new Date(now.getTime() + LEASE_MS) }, $inc: { tries: 1 } }, { sort: { _id: 1 }, returnDocument: "after", lean: true });
    if (!g) break;
    await sendGroup(g, { slot, topic, today, key: run, around, stopAt });
    n += 1;
  }
  return n;
}

async function sendGroup(g, { slot, topic, today, key, around, stopAt }) {
  const mine = { _id: g._id, lock: g.lock, state: "working" };
  const out = NOTHING();
  let stop = stopAt;
  const sum = () => ({ ...sumTotals([{ ...g.totals, failed: 0 }, out]) }); // with what earlier tries did; those that failed then are tried again now
  const { one, flush, flushAll } = phoneSender({ slot, topic, key, today, clock: () => new Date(), around, out, giveUp: () => (stop = 0) });
  let whole = false;
  let beating = Promise.resolve();
  const beat = setInterval(() => {
    flush(true);
    // Still at it. When the group is no longer ours (this server was asleep for too long), another worker has it: stop at once.
    beating = PushGroup.updateOne(mine, { $set: { until: new Date(Date.now() + LEASE_MS), totals: sum() } }).then((r) => r.matchedCount || (stop = 0), () => {});
  }, BEAT_MS);
  try {
    let last = null;
    while (Date.now() < stop) {
      const range = { ...inGroup(g), ...(last ? { $gt: last } : {}) };
      if (last) delete range.$gte;
      const list = await NearbyPush.find({ ...waitingPhones(slot, key, new Date()), ...(Object.keys(range).length ? { _id: range } : {}) }).select("endpoint keys lang loc day sent").sort({ _id: 1 }).hint({ _id: 1 }).limit(PAGE).lean();
      let i = 0;
      await eachLimited(
        async () => list[i++],
        CONCURRENCY,
        async (sub) => {
          await one(sub).catch((e) => {
            out.failed += 1;
            console.error("[nearby-push] a phone was skipped:", e?.message);
          });
          await flush();
        },
        () => stop
      );
      if (i < list.length) break;
      if (list.length < PAGE) {
        whole = Date.now() < stop;
        break;
      }
      last = list[list.length - 1]._id;
    }
  } catch (e) {
    console.error("[nearby-push] a group of phones stopped halfway:", e?.message);
  } finally {
    clearInterval(beat);
  }
  await beating;
  const marked = await flushAll();
  const ok = whole && marked && !out.failed;
  const state = ok ? "done" : g.tries >= MAX_TRIES && whole ? "failed" : "waiting";
  const save = { $set: { state, totals: sum(), notBefore: new Date(Date.now() + (whole ? AGAIN_MS : 0)) }, $unset: { lock: 1, until: 1 }, ...(whole ? {} : { $inc: { tries: -1 } }) }; // (cut off by the clock is not a try)
  await PushGroup.updateOne(mine, save).catch((e) => console.error("[nearby-push] a group could not be closed:", e?.message)); // it frees itself
}

/** All groups of a time of day together, written down where the admin's Trending page reads it. */
export async function noteGroups(run) {
  const { slot } = parseRun(run);
  const s = await groupState(run);
  if (!slot || !s) return { slot: slot?.id, status: "off" };
  const { failed, ...rest } = s.totals;
  const result = { slot: slot.id, candidates: handled(s.totals) + failed + s.remaining, ...rest, failed, remaining: s.remaining, groups: s.groups, open: s.open };
  await noteRun(slot.id, { ...result, startedAt: s.startedAt });
  return result;
}

/** { groups, open, working, failedGroups, remaining (about how many phones), totals, startedAt } of one time of day, or null. */
export async function groupState(run) {
  await connectDB();
  const [plan, rows] = await Promise.all([PushGroup.findById(run).lean(), PushGroup.find(groupsOf(run)).select("state totals").lean()]);
  if (!plan) return null;
  const totals = sumTotals(rows.map((r) => r.totals));
  const count = (...st) => rows.filter((r) => st.includes(r.state)).length;
  const left = count("waiting", "working");
  // About: a group's phones less the ones it has handled. Many of them may not want this time of day at all.
  const each = Math.min(GROUP_PHONES, Math.ceil((plan.phones || 0) / (plan.groups || 1)));
  const remaining = rows.filter((r) => ["waiting", "working"].includes(r.state)).reduce((n, r) => { const t = sumTotals([r.totals]); return n + Math.max(0, each - handled(t) - t.failed); }, 0);
  return { groups: plan.groups, open: left, working: count("working"), failedGroups: count("failed"), remaining, totals, startedAt: plan.startedAt };
}

/** Today's times of day for the admin's page: [{ slot, ...groupState }]. */
export async function todaysGroups(now = new Date()) {
  const all = await Promise.all(PUSH_SLOTS.map(async (s) => ({ slot: s.id, time: s.time, ...(await groupState(`${istToday(now)}:${s.id}`)) })));
  return all.filter((s) => s.groups);
}

/** The queue was switched off: the groups not sent yet go back to the way of sending without a queue, which finds the phones without a mark. */
export async function dropGroups(now = new Date()) {
  await connectDB();
  const today = istToday(now);
  for (const s of PUSH_SLOTS) {
    const run = `${today}:${s.id}`;
    const plan = await PushGroup.findById(run).lean();
    if (!plan || isLate(plan, now)) continue;
    const r = await PushGroup.updateMany({ ...groupsOf(run), state: { $in: ["waiting", "working"] } }, { $set: { state: "dropped" }, $unset: { lock: 1, until: 1 } });
    if (!r.modifiedCount) continue;
    const { totals } = await groupState(run);
    await handOver(s.id, { day: today, state: "open", startedAt: plan.startedAt, from: hash32(run), round: 0, at: "", totals: { ...NOTHING(), ...totals, failed: 0, checked: handled(totals) } });
  }
}
