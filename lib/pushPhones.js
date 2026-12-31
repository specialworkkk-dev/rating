// What the two ways of sending a time of day share (lib/nearbyPush.js: one call after another; lib/pushGroups.js: groups, several workers at once):
// choosing the shop for a phone, sending, and marking the phone as handled today.
import { createHash } from "node:crypto";
import webpush from "web-push";
import { pushConfigured, vapidStatus } from "@/lib/offers";
import { buildMessage, DAILY_CAP, LOCATION_FRESH_DAYS, pickForSlot, whyNoPick } from "@/lib/nearbyPushCore";
import NearbyPush from "@/models/NearbyPush";

export const CONCURRENCY = 100; // messages on their way at the same time
const TTL_SECONDS = 6 * 3600; // a phone that is off still gets a meal-time message for a few hours, not the next day
export const PAGE = 2000; // phones read at a time
const WRITE_BATCH = 200;

export const hash32 = (v) => createHash("sha256").update(v).digest("base64url").slice(0, 32);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Do `fn` for each item that `next()` hands out (null: no more), `n` at a time, starting nothing after `stopAt()`. */
export async function eachLimited(next, n, fn, stopAt) {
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

export async function send(sub, message, { dry }) {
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
export function keysOff() {
  if (!pushConfigured()) return { status: "off", reason: "VAPID keys missing" };
  const keys = vapidStatus();
  return keys.status === "ok" ? null : { status: "off", reason: keys.status };
}

export const NOTHING = () => ({ checked: 0, sent: 0, nothingNear: 0, why: { noShop: 0, closed: 0, noDeal: 0 }, capped: 0, removed: 0, failed: 0 });

/** The phones that want this time of day, with a position that is still true, not handled today. */
export const waitingPhones = (slot, key, now) => ({ topics: slot.topic, locAt: { $gte: new Date(now.getTime() - LOCATION_FRESH_DAYS * 86400e3) }, "loc.lat": { $exists: true }, done: { $ne: key } });

/**
 * One run's way of handling a phone. `key`: "<day>:<slot>"; `out`: the numbers it adds to; `around`: the shops near a place (lib/pushShops.js);
 * `giveUp()`: called when the marks can't be written any more, so nothing may be sent after it. Returns { one(phone), flush(force), flushAll() }.
 */
export function phoneSender({ slot, topic, key, today, clock, around, out, dry = false, plan, giveUp }) {
  // "Handled today" marks are written in batches (one round trip per 200 phones, not one per phone). Each adds to what is stored, so another slot's mark is never lost.
  let marks = [];
  let gone = [];
  let trouble = 0;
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
      if (++trouble >= 3) giveUp(); // no marks, no more messages: the next call goes on from here
      else await sleep(500);
    }
  };

  const flushAll = async () => {
    for (let i = 0; i < 4 && (marks.length || gone.length); i++) await flush(true);
    return !marks.length && !gone.length;
  };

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

  return { one, flush, flushAll };
}
