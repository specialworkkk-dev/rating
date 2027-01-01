import { createHmac, randomInt } from "node:crypto";
import { offersLive } from "@/lib/offers";
import { cleanPhone, phoneDigits } from "@/lib/phone";
import { pickPrize } from "@/lib/wheelCore";
import Follower from "@/models/Follower";
import Offer from "@/models/Offer";
import WheelSpin from "@/models/WheelSpin";
import WhatsAppOptIn from "@/models/WhatsAppOptIn";

/** Spin & Win works only while the add-on is on, Offers is on and the shop is live. */
export const wheelLive = (shop) => Boolean(shop?.wheelEnabled) && offersLive(shop);

const hash = (v) => createHmac("sha256", process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || "dev-secret").update(v).digest("base64url").slice(0, 26);

/** The shop's current Spin & Win offer (the newest one switched on and not ended), or null. */
export function activeWheelOffer(shopId) {
  return Offer.findOne({ shopId, "wheel.enabled": true, $or: [{ endsAt: null }, { endsAt: { $gt: new Date() } }] })
    .sort({ sentAt: -1 })
    .select("shopId text endsAt wheel")
    .lean();
}

/**
 * Who is asking, and are they really a follower of this shop? Only people who
 * followed (or joined on WhatsApp) can spin. Returns { who, all } or null; `all`: every way this person is known (they may have
 * spun as a follower and joined on WhatsApp later: that is still one person, with one spin).
 */
export async function identify(shopId, { endpoint, phone }) {
  const p = cleanPhone(phone);
  const all = [];
  if (p.value && (await WhatsAppOptIn.exists({ shopId, phone: p.value }))) all.push(hash(`ph:${phoneDigits(p.value).slice(-10)}`));
  if (typeof endpoint === "string" && endpoint.length <= 1000 && (await Follower.exists({ shopId, endpoint }))) all.push(hash(`ep:${endpoint}`));
  return all.length ? { who: all[0], all } : null;
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => `SW-${Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("")}`;

/** What the customer is shown about a spin. */
export function spinView(s, wheel) {
  const mode = wheel?.codeMode || "auto"; // offers made before this choice existed always had a code each
  const code = mode === "none" ? null : mode === "own" ? wheel.ownCode || null : s.code;
  return { prize: { id: s.prizeId, label: s.label }, code, codeMode: mode, expiresAt: s.expiresAt, used: Boolean(s.redeemedAt), wonAt: s.createdAt };
}

/** An earlier spin of this person (see identify), or null. */
export const spinOf = (offerId, me) => WheelSpin.findOne({ offerId, who: { $in: me.all } }).sort({ createdAt: 1 }).lean();

/**
 * Spin once for this person. The prize is chosen here (never in the browser);
 * its stock goes down atomically so a prize can't be given out more than the
 * owner set, even when many people spin at the same moment.
 * Returns { spin, already } or { soldOut: true }.
 */
export async function spinWheel(offer, me) {
  const { who } = me;
  const existing = await spinOf(offer._id, me);
  if (existing) return { spin: existing, already: true };
  let current = offer;
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt > 0) {
      current = await Offer.findById(offer._id).select("wheel").lean();
      if (!current?.wheel?.enabled) return { soldOut: true };
    }
    const prize = pickPrize(current.wheel.prizes);
    if (!prize) return { soldOut: true };
    const taken = await Offer.updateOne({ _id: offer._id, "wheel.prizes": { $elemMatch: { id: prize.id, stock: { $gt: 0 } } } }, { $inc: { "wheel.prizes.$.stock": -1 } });
    if (!taken.modifiedCount) continue; // someone just took the last one: pick again
    const giveBack = () => Offer.updateOne({ _id: offer._id, "wheel.prizes.id": prize.id }, { $inc: { "wheel.prizes.$.stock": 1 } }).catch(() => {});
    const expiresAt = new Date(Date.now() + (current.wheel.useDays || 7) * 86400e3);
    for (let t = 0; t < 5; t++) {
      try {
        const spin = await WheelSpin.create({ offerId: offer._id, shopId: offer.shopId, who, prizeId: prize.id, label: prize.label, code: newCode(), expiresAt, purgeAt: new Date(expiresAt.getTime() + 30 * 86400e3) });
        return { spin: spin.toObject(), already: false };
      } catch (err) {
        if (err?.code === 11000 && err.keyPattern?.code) continue; // same code twice: new code
        await giveBack();
        if (err?.code === 11000) return { spin: await WheelSpin.findOne({ offerId: offer._id, who }).lean(), already: true }; // two taps at once
        throw err;
      }
    }
    await giveBack();
    throw new Error("could not make a unique code");
  }
  return { soldOut: true };
}
