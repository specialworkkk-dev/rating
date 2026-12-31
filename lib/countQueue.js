// The queue for taps, likes, banner counts and visits (Admin → Services → Queues). Instead of one trip to the database per phone, what phones send
// waits in Redis for up to a minute, and one worker saves hundreds together (lib/countSave.js). With the switches off, or when Redis is missing, full
// or doesn't answer, nothing waits: it is saved at once, the way it always was.
//
//   rb:q       the waiting line        rb:q:busy / rb:q:id   the group being saved and its name (a worker that stopped halfway leaves them; the next one saves that group again)
//   rb:q:bad   groups that could not be saved 5 times       rb:v:<day>   the phones of a day (a counter of different phones, right to about 1 %)
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { after } from "next/server";
import { connectDB } from "@/lib/db";
import { mayCount, phoneId } from "@/lib/crowdLimit";
import { istToday } from "@/lib/dealsCore";
import { getQueues, noteQueue } from "@/lib/queues";
import { redis, redisReady, redisUp } from "@/lib/redis";
import { saveLiveVisits } from "@/lib/visits";

const Q = "rb:q";
const BUSY = "rb:q:busy";
const ID = "rb:q:id";
const TRIES = "rb:q:tries";
const LOCK = "rb:q:lock";
const BAD = "rb:q:bad";
const VISITS = (day) => `rb:v:${day}`;

const GROUP = 500; // phones' messages saved together (each can hold up to 20 counts)
const FULL = 300_000; // more than this waiting: something is wrong with the saving, so new counts are saved directly for a while
const LOCK_MS = 60_000;
const MAX_TRIES = 5;
const KEEP_BAD = 20;
const VISIT_TTL = 5 * 86400;
let fullUntil = 0;

/** Give what one phone sent to the queue. Returns the events it did NOT take (all of them when the queues are off): the caller saves those. */
export async function queueCounts({ net, d, events }) {
  if (!events.length || !redisUp()) return events;
  const on = await getQueues();
  if (!on.taps && !on.visits) return events;
  try {
    if (on.taps) {
      if (Date.now() < fullUntil) return events;
      const entry = { i: net.key, ...(net.shared ? { s: 1 } : {}), ...(phoneId(d) ? { d } : {}), t: Date.now(), e: events };
      const [length] = await redis([["RPUSH", Q, JSON.stringify(entry)]]);
      if (length > FULL) fullUntil = Date.now() + 30_000;
      if (length % GROUP === 0) later(); // a group is ready: don't wait for the minute
      return [];
    }
    const visit = events.find((e) => e[0] === "v");
    if (!visit || !phoneId(d)) return events;
    if (await mayCount("visit", net, "all")) {
      const { visitHash } = await import("@/lib/countSave");
      await redis([["PFADD", VISITS(istToday()), visitHash(d)]]);
    }
    return events.filter((e) => e !== visit);
  } catch (err) {
    console.error("[queue] Redis didn't take a count, so it is saved directly:", err?.message);
    return events;
  }
}

function later() {
  try {
    after(() => drainCounts({ budgetMs: 20_000 }));
  } catch {
    /* not inside a request: the next minute does it */
  }
}

// Take the next group: the one a stopped worker left, else the first of the line. Only while the lock is ours. In one step, so nothing can get lost in between.
const TAKE = `
if redis.call('GET',KEYS[5])~=ARGV[1] then return {'lost'} end
redis.call('PEXPIRE',KEYS[5],ARGV[2])
local id=redis.call('GET',KEYS[3])
if id then return {'group',id,redis.call('LRANGE',KEYS[2],0,-1)} end
local x=redis.call('LRANGE',KEYS[1],0,tonumber(ARGV[3])-1)
if #x==0 then return {'empty'} end
redis.call('DEL',KEYS[2],KEYS[4])
redis.call('RPUSH',KEYS[2],unpack(x))
redis.call('LTRIM',KEYS[1],#x,-1)
redis.call('SET',KEYS[3],ARGV[4])
return {'group',ARGV[4],x}`;
const DONE = `if redis.call('GET',KEYS[2])==ARGV[1] then redis.call('DEL',KEYS[1],KEYS[2],KEYS[3]) end return 1`;
// Put a group aside: with its reason, in front of the others put aside.
const ASIDE = `
if redis.call('GET',KEYS[2])~=ARGV[1] then return 0 end
redis.call('LPUSH',KEYS[4],ARGV[2])
redis.call('LTRIM',KEYS[4],0,tonumber(ARGV[3])-1)
redis.call('DEL',KEYS[1],KEYS[2],KEYS[3])
return 1`;
const FREE = `if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0`;
const script = (code, keys, args) => ["EVAL", code, String(keys.length), ...keys, ...args.map(String)];
const SLOW = { timeoutMs: 10_000 };

const parse = (rows) =>
  rows.map((r) => {
    try {
      return typeof r === "string" ? JSON.parse(r) : r;
    } catch {
      return null;
    }
  });

/** Count different phones per day in Redis: [[day, hash], ...]. */
async function countVisits(rows) {
  const days = new Map();
  for (const [day, h] of rows) days.has(day) ? days.get(day).push(h) : days.set(day, [h]);
  await redis([...days].map(([day, list]) => ["PFADD", VISITS(day), ...new Set(list)]), SLOW);
}

/** Save what is waiting, group by group, until the line is empty or the time is up. One worker at a time. Returns { status, saved, groups }. */
export async function drainCounts({ budgetMs = 50_000 } = {}) {
  if (!redisReady()) return { status: "off" };
  const { saveBatch } = await import("@/lib/countSave");
  const began = Date.now();
  const me = randomUUID();
  const [got] = await redis([["SET", LOCK, me, "NX", "PX", LOCK_MS]], SLOW);
  if (got !== "OK") return { status: "busy" };
  const out = { status: "ok", saved: 0, groups: 0 };
  try {
    while (Date.now() - began < budgetMs) {
      const [[state, id, rows]] = await redis([script(TAKE, [Q, BUSY, ID, TRIES, LOCK], [me, LOCK_MS, GROUP, randomUUID().slice(0, 13)])], SLOW);
      if (state !== "group") break;
      const { visits } = await getQueues();
      try {
        out.saved += await saveBatch(parse(rows), id, { countVisits: visits ? countVisits : null });
      } catch (err) {
        out.status = "failed";
        out.reason = String(err?.message || err).slice(0, 200);
        await failedOnce(id, rows, out.reason);
        break; // the same group is tried again the next time
      }
      await redis([script(DONE, [BUSY, ID, TRIES], [id])], SLOW);
      out.groups += 1;
    }
  } finally {
    await redis([script(FREE, [LOCK], [me])], SLOW).catch(() => {}); // (else it frees itself after a minute)
  }
  if (out.groups) await noteQueue({ qSave: { at: new Date(), saved: out.saved, ms: Date.now() - began } });
  return out;
}

/** A group could not be saved. When the database itself is away, everything simply waits; a group that fails 5 times with a working database is put aside, so it can't hold up the ones behind it. */
async function failedOnce(id, rows, reason) {
  console.error("[queue] a group of waiting counts could not be saved:", reason);
  try {
    await connectDB();
    await mongoose.connection.db.admin().ping({ maxTimeMS: 5000 });
  } catch {
    return;
  }
  const [tries] = await redis([["INCR", TRIES]], SLOW);
  if (tries < MAX_TRIES) return;
  await redis([script(ASIDE, [BUSY, ID, TRIES, BAD], [id, JSON.stringify({ at: Date.now(), reason, rows }), KEEP_BAD])], SLOW);
  console.error("[queue] a group of waiting counts was put aside after 5 tries:", reason);
}

/** Put the groups that were set aside back in the line. Returns how many. */
export async function retryAside() {
  let n = 0;
  for (; n < KEEP_BAD; n++) {
    const [last] = await redis([["LINDEX", BAD, -1]], SLOW);
    if (!last) break;
    const { rows } = JSON.parse(last);
    await redis([...(rows?.length ? [["RPUSH", Q, ...rows]] : []), ["RPOP", BAD]], SLOW); // in the line first: a count that comes twice counts once
  }
  return n;
}

/** Write the number of phones of today and yesterday down in the database, where the admin's pages read it. */
export async function saveVisitCounts(now = new Date()) {
  if (!redisReady()) return;
  const days = [istToday(now), istToday(new Date(now.getTime() - 86_400_000))];
  const n = await redis(days.map((d) => ["PFCOUNT", VISITS(d)]), SLOW);
  await saveLiveVisits(days.map((d, i) => [d, Number(n[i]) || 0]));
  await redis(days.map((d) => ["EXPIRE", VISITS(d), VISIT_TTL]), SLOW);
}

/** What the every-minute job does for this queue. Asks Redis as little as it can: every question counts towards its allowance. */
export async function tickCounts(now = new Date()) {
  if (!redisReady()) return { status: "off" };
  const on = await getQueues({ fresh: true });
  const minute = Math.floor(now.getTime() / 60_000);
  const active = on.taps || on.visits;
  if (!active && minute % 10) return { status: "off" }; // switched off: only now and then, for something left behind
  const [waiting, left] = await redis([["LLEN", Q], ["EXISTS", BUSY]], SLOW);
  const out = waiting || left ? await drainCounts() : { status: "ok", saved: 0, groups: 0 };
  if (on.visits && minute % 5 === 0) await saveVisitCounts(now);
  return out;
}

/** For the admin's page: { waiting, busy, aside: [{ at, reason, n }], visitsToday }. Throws when Redis doesn't answer. */
export async function countQueueState() {
  const [waiting, busy, aside, visitsToday] = await redis([["LLEN", Q], ["LLEN", BUSY], ["LRANGE", BAD, "0", "-1"], ["PFCOUNT", VISITS(istToday())]], SLOW);
  return { waiting, busy, visitsToday, aside: parse(aside).filter(Boolean).map((b) => ({ at: new Date(b.at).toISOString(), reason: String(b.reason || ""), n: b.rows?.length || 0 })) };
}
