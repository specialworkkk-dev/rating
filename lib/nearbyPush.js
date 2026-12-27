import { createHash } from "node:crypto";
import webpush from "web-push";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { cellOf } from "@/lib/dealsArea";
import { getAreaCached } from "@/lib/deals";
import { pushConfigured, vapidStatus } from "@/lib/offers";
import { buildMessage, buildReminder, DAILY_CAP, LOCATION_FRESH_DAYS, PUSH_TOPICS, pickForSlot, reminderAction, slotById, whyNoPick } from "@/lib/nearbyPushCore";
import AppSetting from "@/models/AppSetting";
import Deal from "@/models/Deal";
import NearbyPush from "@/models/NearbyPush";
import NearbyRemind from "@/models/NearbyRemind";
import Shop from "@/models/Shop";

const CONCURRENCY = 20;
const TTL_SECONDS = 6 * 3600; // a phone that is off still gets a meal-time message for a few hours, not the next day
const BUDGET_MS = 48_000; // stop before the 60 s limit; the next call carries on with the phones not yet handled
const KEEP_DAYS = 120;

export const pushId = (endpoint) => createHash("sha256").update(endpoint).digest("base64url").slice(0, 32);

const WRITE_BATCH = 200;

async function eachLimited(items, n, fn, stopAt) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length && Date.now() < stopAt) await fn(items[i++]);
    })
  );
  return i; // how many were started
}

async function send(sub, message, { dry }) {
  if (dry) return { ok: true };
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(message), { TTL: TTL_SECONDS, urgency: "normal", timeout: 8000, topic: String(message.tag || "").slice(0, 32).replace(/[^A-Za-z0-9_-]/g, "") || undefined });
    return { ok: true };
  } catch (err) {
    return { ok: false, gone: err?.statusCode === 404 || err?.statusCode === 410 };
  }
}

/** Remember when a job last ran (and what it did), so the admin can see the outside scheduler really calls it. Never fails the job. */
async function noteRun(name, out) {
  const run = { at: new Date(), sent: out.sent || 0, candidates: out.candidates ?? out.due ?? 0, status: out.status || "ok" };
  for (const k of ["reason", "capped", "failed", "removed", "skipped", "why"]) if (out[k] != null) run[k] = out[k];
  await AppSetting.updateOne({ _id: "nearbypush" }, { $set: { [`pushRuns.${name}`]: run } }, { upsert: true }).catch(() => {});
}

/** A run that could not start (the notification keys are missing): still written down, so the admin sees it instead of "never run". */
async function noteOff(name, out, dry) {
  if (!dry) {
    await connectDB().catch(() => {});
    await noteRun(name, out);
  }
  return out;
}

/**
 * Send one time-of-day notification ("morning", "lunch", ...) to every phone that asked for it and has a shop with a matching deal near it.
 * Safe to call again for the same slot (a phone already handled today is skipped), so a slow run can simply be repeated.
 * `dry`: work out who would get what, send nothing, change nothing.
 */
export async function runSlot(slotId, { now = new Date(), dry = false } = {}) {
  const slot = slotById(slotId);
  if (!slot) return { error: "Unknown slot" };
  if (!dry) {
    if (!pushConfigured()) return noteOff(slot.id, { status: "off", reason: "VAPID keys missing" }, dry);
    const keys = vapidStatus();
    if (keys.status !== "ok") return noteOff(slot.id, { status: "off", reason: keys.status }, dry);
  }
  await connectDB();
  const today = istToday(now);
  const key = `${today}:${slot.id}`;
  const topic = PUSH_TOPICS.find((t) => t.id === slot.topic);
  const stopAt = Date.now() + BUDGET_MS;
  const fresh = new Date(now.getTime() - LOCATION_FRESH_DAYS * 86400e3);
  const subs = await NearbyPush.find({ topics: slot.topic, locAt: { $gte: fresh }, "loc.lat": { $exists: true }, done: { $ne: key } }).limit(8000).lean();

  // One list of shops per ~5 km square, shared by every phone in it (the same cached copy the app uses).
  const areas = new Map();
  const shopsFor = async (cell) => {
    const k = `${cell.cx}_${cell.cy}`;
    if (!areas.has(k)) areas.set(k, getAreaCached(cell).catch((e) => { console.error("[nearby-push] could not load the shops of a square", e?.message); return null; }));
    return areas.get(k);
  };

  const out = { slot: slot.id, candidates: subs.length, sent: 0, nothingNear: 0, why: { noShop: 0, closed: 0, noDeal: 0 }, capped: 0, removed: 0, failed: 0, plan: dry ? [] : undefined };
  const gone = [];
  // "Handled today" marks are written in batches (one round trip per 200 phones, not one per phone), so a run gets through many more phones in its time.
  const writes = [];
  const flush = async () => {
    const batch = writes.splice(0);
    if (batch.length) await NearbyPush.bulkWrite(batch, { ordered: false });
  };
  const started = await eachLimited(
    subs,
    CONCURRENCY,
    async (sub) => {
      const cell = cellOf(sub.loc.lat, sub.loc.lng);
      const shops = cell ? await shopsFor(cell) : [];
      if (shops === null) return void (out.failed += 1); // the shop list could not be read: leave this phone for the next call instead of marking the slot done
      const sentToday = sub.day === today ? sub.sent || 0 : 0;
      let sentNow = false;
      if (sentToday >= DAILY_CAP) out.capped += 1;
      else {
        const pick = pickForSlot({ shops, at: sub.loc, category: topic.category, seed: `${sub._id}:${key}`, now });
        if (!pick) {
          out.nothingNear += 1;
          out.why[whyNoPick({ shops, at: sub.loc, category: topic.category, now })] += 1;
        }
        else {
          const message = buildMessage({ lang: sub.lang, slot, pick, day: today });
          if (dry) out.plan.push({ sub: String(sub._id).slice(0, 6), lang: sub.lang, ...message });
          const r = await send(sub, message, { dry });
          if (r.ok) {
            out.sent += 1;
            sentNow = true;
          } else if (r.gone) {
            gone.push(sub._id);
            out.removed += 1;
            return;
          } else return void (out.failed += 1); // a temporary failure: not marked done, so a repeated call tries again
        }
      }
      if (!dry) {
        const same = sub.day === today;
        writes.push({ updateOne: { filter: { _id: sub._id }, update: { $set: { day: today, done: [...(same ? sub.done || [] : []), key], sent: (same ? sub.sent || 0 : 0) + (sentNow ? 1 : 0) } } } });
        if (writes.length >= WRITE_BATCH) await flush();
      }
    },
    stopAt
  );
  await flush();
  if (gone.length && !dry) await NearbyPush.deleteMany({ _id: { $in: gone } });
  out.remaining = Math.max(0, subs.length - started);
  if (!dry) await noteRun(slot.id, out);
  return out;
}

/** Send the "Remind me" notifications that are due (called every 15 to 30 minutes). */
export async function runReminders({ now = new Date(), dry = false } = {}) {
  if (!dry) {
    if (!pushConfigured()) return noteOff("remind", { status: "off", reason: "VAPID keys missing" }, dry);
    const keys = vapidStatus();
    if (keys.status !== "ok") return noteOff("remind", { status: "off", reason: keys.status }, dry);
  }
  await connectDB();
  const due = await NearbyRemind.find({ sentAt: { $exists: false }, notifyAt: { $lte: now } }).limit(2000).lean();
  const out = { due: due.length, sent: 0, skipped: 0, removed: 0, failed: 0, plan: dry ? [] : undefined };
  if (!due.length) {
    if (!dry) await noteRun("remind", out);
    return out;
  }
  const deals = new Map((await Deal.find({ _id: { $in: due.map((r) => r.dealId) } }).select("name imageUrl shopId endsAt hidden percent newPrice oldPrice").lean()).map((d) => [String(d._id), d]));
  const shops = new Map((await Shop.find({ _id: { $in: [...new Set([...deals.values()].map((d) => d.shopId))] } }).select("name slug logoUrl dealsLocation").lean()).map((s) => [String(s._id), s]));
  const subs = new Map((await NearbyPush.find({ _id: { $in: [...new Set(due.map((r) => r.pushId))] } }).lean()).map((s) => [String(s._id), s]));
  const mark = (r) => (dry ? null : NearbyRemind.updateOne({ _id: r._id }, { $set: { sentAt: new Date() } }));
  await eachLimited(
    due,
    CONCURRENCY,
    async (r) => {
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
      } else out.failed += 1;
    },
    Date.now() + BUDGET_MS
  );
  if (!dry) await noteRun("remind", out);
  return out;
}

export const KEEP_MS = KEEP_DAYS * 86400e3;
