// Boost, the database side: the admin's settings, a shop's bookings, and what the admin does with a request. Rules live in lib/boostCore.js.
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { adsEnabled, isAdImage } from "@/lib/ads";
import { keepThroughBoost, shownProducts } from "@/lib/boostHold";
import { unseenTimes } from "@/lib/boostLost";
import { clearNearbyCache, listable } from "@/lib/deals";
import { rulesFor } from "@/lib/dealsBillingCore";
import { istToday } from "@/lib/dealsCore";
import { getDealsSettings } from "@/lib/dealsSettings";
import { activeUntil, isShopActive, pauseReason } from "@/lib/shop";
import {
  ACTIONS,
  boostState,
  capKey,
  daysAllowed,
  cleanBoostConfig,
  endDay,
  fmtDay,
  fullConfig,
  hasRoom,
  holdsPlace,
  addDays,
  MAX_OPEN_REQUESTS,
  offersFor,
  planBoost,
  dayKey,
  refundFor,
} from "@/lib/boostCore";
import AdCampaign from "@/models/AdCampaign";
import AdStat from "@/models/AdStat";
import AppSetting from "@/models/AppSetting";
import Boost from "@/models/Boost";
import Deal from "@/models/Deal";
import Shop from "@/models/Shop";

const OPEN = ["requested", "approved"];
const fail = (error, code, status = 400) => ({ error, code, status });

let memo = null;
const MEMO_MS = 8_000;

/** The admin's settings: { cfg (always complete), paused }. */
export async function getBoostSettings({ fresh = false } = {}) {
  if (!fresh && memo && Date.now() - memo.at < MEMO_MS) return memo.value;
  await connectDB();
  const doc = await AppSetting.findById("boost").select("boostCfg boostPaused boostChangedAt boostChangedBy").lean();
  const value = { cfg: fullConfig(doc?.boostCfg), paused: Boolean(doc?.boostPaused), at: doc?.boostChangedAt ? doc.boostChangedAt.toISOString() : null, by: doc?.boostChangedBy || null };
  memo = { at: Date.now(), value };
  return value;
}

/** Save the admin's settings (checked by cleanBoostConfig). Returns { ok, cfg } or { error }. */
export async function saveBoostSettings({ cfg, paused }, by) {
  await connectDB();
  const set = { boostChangedAt: new Date(), boostChangedBy: by };
  if (cfg !== undefined) {
    const r = cleanBoostConfig(cfg);
    if (r.error) return { error: r.error };
    set.boostCfg = r.data;
  }
  if (typeof paused === "boolean") set.boostPaused = paused;
  await AppSetting.updateOne({ _id: "boost" }, { $set: set }, { upsert: true });
  memo = null;
  return { ok: true, ...(await getBoostSettings({ fresh: true })) };
}

/** Why this shop can't use Boost right now, or null. */
export function blockReason(shop, settings) {
  if (!shop?.boostOn) return "off";
  if (pauseReason(shop)) return "plan";
  if (settings.paused) return "paused";
  const loc = shop.dealsLocation;
  if (!(shop.dealsLimit > 0) || !Number.isFinite(loc?.lat) || !Number.isFinite(loc?.lng)) return "location";
  return null;
}

/** How many products a shop has on show right now (a boost has nothing to show without one). */
async function liveProducts(shopId) {
  return Deal.countDocuments({ shopId, endsAt: { $gte: new Date() }, hidden: { $ne: true } });
}

const SHOP_FIELDS = "name slug status trialEndsAt paidUntil dealsLimit dealsMaxDays dealsPrice dealsFee dealsLocation boostOn boostDiscountPct boostFree";
export const loadBoostShop = (id) => Shop.findById(id).select(SHOP_FIELDS).lean();

const lastDayOf = (products) => (products || []).reduce((m, p) => (p.till > m ? p.till : m), "") || null;

/** Paid boosts that go on tomorrow while their shop has nothing to show then: the admin's warning list. */
async function runningEmpty(today) {
  const tomorrow = addDays(today, 1);
  const docs = await Boost.find({ status: "paid", startsOn: { $lte: tomorrow }, endsOn: { $gte: tomorrow } }).select("shopId shopName shopSlug type startsOn endsOn").limit(2000).lean();
  if (!docs.length) return [];
  const shops = await Shop.find({ _id: { $in: docs.map((d) => d.shopId) } }).select("_id dealsLimit").lean();
  const shown = await shownProducts(shops);
  return docs
    .map((d) => ({ id: String(d._id), shopId: String(d.shopId), shopName: d.shopName || d.shopSlug || "", type: d.type, endsOn: d.endsOn, running: d.startsOn <= today, till: lastDayOf(shown.get(String(d.shopId))) }))
    .filter((d) => !d.till || d.till < tomorrow);
}

/** Views and taps per booking: { [boostId]: { views, clicks } }. A banner's figures belong to its campaign; a featured shop's to the boost itself. */
async function statsFor(boosts) {
  const idOf = (b) => (b.type === "banner" ? b.campaignId : b._id);
  const ids = boosts.map(idOf).filter(Boolean);
  if (!ids.length) return {};
  const rows = await AdStat.aggregate([{ $match: { adId: { $in: ids } } }, { $group: { _id: "$adId", views: { $sum: "$views" }, clicks: { $sum: "$clicks" } } }]);
  const byAd = Object.fromEntries(rows.map((r) => [String(r._id), r]));
  const out = {};
  for (const b of boosts) {
    const r = byAd[String(idOf(b) || "")];
    out[String(b._id)] = { views: r?.views || 0, clicks: r?.clicks || 0 };
  }
  return out;
}

/** While the admin has all banners switched off, none can be asked for: it would be paid for and not seen. */
const offeredCfg = (cfg, adsOn) => (adsOn ? cfg : { ...cfg, types: { ...cfg.types, banner: false } });

/** Paid banners still to run that customers can't see now: Map of booking id → "off" (all banners switched off) or "paused" (on the Ads page). */
async function hiddenBanners(boosts, today, adsOn) {
  const running = boosts.filter((b) => b.type === "banner" && b.status === "paid" && b.endsOn >= today);
  if (!running.length) return new Map();
  if (!adsOn) return new Map(running.map((b) => [String(b._id), "off"]));
  const paused = await AdCampaign.find({ boostId: { $in: running.map((b) => b._id) }, paused: true }).select("boostId").lean();
  return new Map(paused.map((c) => [String(c.boostId), "paused"]));
}

const publicBoost = (b, stats, today, paused = false) => ({
  paused, // paid for, but customers don't see it at the moment
  id: String(b._id),
  type: b.type,
  areaLabel: b.areaLabel || "",
  days: b.days,
  startsOn: b.startsOn,
  endsOn: b.endsOn,
  price: b.price,
  listPrice: b.listPrice ?? b.price,
  discountPct: b.discountPct || 0,
  usedFree: Boolean(b.usedFree),
  freeBack: Boolean(b.freeBack),
  status: b.status,
  state: boostState(b, today),
  image: b.image || "",
  adminNote: b.adminNote || "",
  payRef: b.payRef || "",
  note: b.note || "",
  views: stats?.views || 0,
  clicks: stats?.clicks || 0,
  createdAt: b.createdAt ? b.createdAt.toISOString() : null,
});

/** Everything the owner's Boost page needs: whether it is open to them, the offers, and their bookings with figures. */
export async function ownerBoostView(shop) {
  await connectDB();
  const settings = await getBoostSettings();
  const reason = blockReason(shop, settings);
  const today = istToday();
  const [mine, products, shown, shared, adsOn] = await Promise.all([Boost.find({ shopId: shop._id }).sort({ createdAt: -1 }).limit(60).lean(), liveProducts(shop._id), shownProducts([shop]), getDealsSettings(), adsEnabled()]);
  const rules = rulesFor(shop, shared);
  // A free boost nobody checked before its days passed is not lost: the request is closed and the free boost goes back (once).
  let free = shop.boostFree || 0;
  for (const b of mine) {
    if (b.status !== "requested" || !b.usedFree || b.endsOn >= today) continue;
    const set = { status: "cancelled", freeBack: true, endedAt: new Date() };
    const closed = await Boost.updateOne({ _id: b._id, status: "requested" }, { $set: set });
    if (!closed.modifiedCount) continue;
    await refundFree(b);
    Object.assign(b, set);
    free++;
  }
  const [stats, hidden] = await Promise.all([statsFor(mine), hiddenBanners(mine, today, adsOn)]);
  const cfg = settings.cfg;
  const till = mine.reduce((m, b) => (b.status === "paid" && b.endsOn >= today && b.endsOn > (m || "") ? b.endsOn : m), null);
  return {
    reason,
    today,
    products, // products on show now: a boost needs at least one
    cover: { products: shown.get(String(shop._id)), maxDays: daysAllowed(rules.maxDays, till, today), price: rules.price }, // do they last as long as the boost? (during one they may be kept to its last day, as on the products page)
    shop: { name: shop.name, free, discountPct: shop.boostDiscountPct || 0 },
    cfg: {
      approval: cfg.approval,
      maxAheadDays: cfg.maxAheadDays,
      pay: cfg.pay,
      phone: cfg.phone,
      terms: cfg.terms,
      offers: { featured: offersFor(cfg, "featured"), banner: offersFor(offeredCfg(cfg, adsOn), "banner") },
    },
    openCount: mine.filter((b) => OPEN.includes(b.status) && boostState(b, today) !== "lapsed").length,
    boosts: mine.map((b) => publicBoost(b, stats[String(b._id)], today, hidden.has(String(b._id)))),
  };
}

/** The bookings that hold a place against a candidate (same type, overlapping days), optionally leaving one out, or only those made before one. */
async function placeHolders(candidate, { excludeId = null, beforeId = null } = {}) {
  const today = istToday();
  const q = { type: candidate.type, status: { $in: ["approved", "paid"] }, endsOn: { $gte: candidate.startsOn }, startsOn: { $lte: candidate.endsOn } };
  if (excludeId) q._id = { $ne: excludeId };
  if (beforeId) q._id = { ...(q._id || {}), $lt: beforeId };
  const docs = await Boost.find(q).select("type areaKm lat lng startsOn endsOn status").limit(2000).lean();
  return docs.filter((d) => holdsPlace(d, today));
}

async function roomCheck(cfg, candidate, opts) {
  const cap = cfg.caps[capKey(candidate.type, candidate.areaId)];
  return hasRoom(candidate, await placeHolders(candidate, opts), Number.isInteger(cap) ? cap : null);
}

const fullMessage = (day) => `That place is taken from ${fmtDay(day)}. Please choose another start day, area or length.`;

/**
 * An owner asks for a boost. body = { type, areaId, days, startsOn, image?, useFree?, note? }.
 * Returns { ok, boost } or { error, code, status }.
 */
export async function createBoost(shop, body) {
  await connectDB();
  const settings = await getBoostSettings({ fresh: true });
  const reason = blockReason(shop, settings);
  if (reason) return fail(reason === "paused" ? "Boosting is paused for now. Please try again later." : "Boost isn’t open for your shop right now.", reason, 403);
  const today = istToday();
  if (!(await liveProducts(shop._id))) return fail("Add at least one product with an offer first. A boost needs something to show.", "products", 409);
  const useFree = body.useFree === true;
  const plan = planBoost({ cfg: offeredCfg(settings.cfg, await adsEnabled()), type: body.type, areaId: body.areaId, days: body.days, startsOn: body.startsOn, today, shop: { discountPct: shop.boostDiscountPct || 0, free: shop.boostFree || 0 }, useFree });
  if (plan.error) return fail(plan.error, plan.code);
  const p = plan.data;

  let image;
  if (p.type === "banner") {
    image = typeof body.image === "string" ? body.image.trim() : "";
    if (!image || !isAdImage(image)) return fail("Upload your banner picture first.", "picture");
  }

  // One shop, one booking of a kind at a time: no second request for days that are already asked for or booked.
  const mine = await Boost.find({ shopId: shop._id, status: { $in: ["requested", "approved", "paid"] }, endsOn: { $gte: today } }).select("type status startsOn endsOn").lean();
  const open = mine.filter((b) => OPEN.includes(b.status) && boostState(b, today) !== "lapsed").length;
  if (open >= MAX_OPEN_REQUESTS) return fail(`You already have ${open} requests waiting. Wait for us to check them first.`, "limit", 429);
  if (mine.some((b) => b.type === p.type && b.startsOn <= p.endsOn && b.endsOn >= p.startsOn)) return fail("You already have this kind of boost for some of those days.", "overlap", 409);

  const cand = { type: p.type, areaId: p.areaId, areaKm: p.areaKm, lat: shop.dealsLocation.lat, lng: shop.dealsLocation.lng, startsOn: p.startsOn, endsOn: p.endsOn };
  const room = await roomCheck(settings.cfg, cand);
  if (!room.ok) return fail(fullMessage(room.fullOn), "full", 409);

  if (useFree) {
    const took = await Shop.updateOne({ _id: shop._id, boostFree: { $gt: 0 } }, { $inc: { boostFree: -1 } });
    if (!took.modifiedCount) return fail("You have no free boost left", "free", 409);
  }
  let doc;
  try {
    doc = await Boost.create({
      shopId: shop._id,
      shopName: shop.name,
      shopSlug: shop.slug,
      type: p.type,
      areaId: p.areaId,
      areaLabel: p.areaLabel,
      ...(p.areaKm != null ? { areaKm: p.areaKm } : {}),
      lat: cand.lat,
      lng: cand.lng,
      days: p.days,
      startsOn: p.startsOn,
      endsOn: p.endsOn,
      listPrice: p.listPrice,
      price: p.price,
      discountPct: p.discountPct,
      usedFree: p.usedFree,
      status: settings.cfg.approval ? "requested" : "approved",
      ...(image ? { image } : {}),
      note: typeof body.note === "string" ? body.note.trim().slice(0, 300) : "",
      });
  } catch (err) {
    if (useFree) await Shop.updateOne({ _id: shop._id }, { $inc: { boostFree: 1 } }); // the free boost was taken above: give it back
    console.error("[boost] could not save a request:", err?.message);
    return fail("Couldn’t send your request. Please try again.", "gen", 500);
  }

  // Two owners sending at the same moment can both see room; the later one (by id) steps aside.
  if (doc.status === "approved") {
    const again = await roomCheck(settings.cfg, cand, { excludeId: doc._id, beforeId: doc._id });
    if (!again.ok) {
      await Boost.deleteOne({ _id: doc._id });
      if (useFree) await Shop.updateOne({ _id: shop._id }, { $inc: { boostFree: 1 } });
      return fail(fullMessage(again.fullOn), "full", 409);
    }
    if (doc.price === 0) {
      const r = await adminAction(String(doc._id), "paid", { by: "free boost" });
      if (r.error) {
        // It could not start: don't leave a half-made booking holding a place (and give the free boost back).
        await Boost.deleteOne({ _id: doc._id, status: "approved" });
        if (useFree) await Shop.updateOne({ _id: shop._id }, { $inc: { boostFree: 1 } });
        return r;
      }
    }
  }
  return { ok: true, id: String(doc._id) };
}

/** The owner takes back a request that isn't paid yet. */
export async function cancelByOwner(shop, id) {
  if (!mongoose.isValidObjectId(id)) return fail("Not found", "missing", 404);
  await connectDB();
  const b = await Boost.findOne({ _id: id, shopId: shop._id }).lean();
  if (!b) return fail("Not found", "missing", 404);
  if (!OPEN.includes(b.status)) return fail("This booking can’t be cancelled here. Please contact us.", "state", 409);
  return adminAction(id, "cancel", { by: "owner", note: "Cancelled by the shop" });
}

// ---- the admin's side ----

/** The campaign a paid banner runs as: an ordinary banner ad aimed at the shop, in the area that was bought. */
async function startBanner(b) {
  const last = await AdCampaign.findOne({}).sort({ order: -1 }).select("order").lean();
  const campaign = await AdCampaign.create({
    title: `Boost: ${b.shopName || b.shopSlug}`,
    advertiser: b.shopName || b.shopSlug,
    image: b.image,
    target: { kind: "shop", value: b.shopSlug },
    startsOn: b.startsOn,
    endsOn: b.endsOn,
    ...(b.areaKm != null && Number.isFinite(b.lat) && Number.isFinite(b.lng) ? { area: { lat: b.lat, lng: b.lng, km: b.areaKm } } : {}),
    price: b.price,
    paid: true,
    order: (last?.order || 0) + 1,
    createdBy: "boost",
    boostId: b._id,
  });
  return campaign._id;
}

const refundFree = (b) => (b.usedFree ? Shop.updateOne({ _id: b.shopId }, { $inc: { boostFree: 1 } }) : null);

/**
 * What the admin (or the owner, for "cancel") does to a booking: approve | paid | reject | cancel.
 * opts = { by, note, ref, startsOn }. Returns { ok, boost } or { error, code, status }.
 */
export async function adminAction(id, action, opts = {}) {
  const rule = ACTIONS[action];
  if (!rule) return fail("Unknown action", "action");
  if (!mongoose.isValidObjectId(id)) return fail("Not found", "missing", 404);
  await connectDB();
  const b = await Boost.findById(id).lean();
  if (!b) return fail("Not found", "missing", 404);
  if (!rule.from.includes(b.status)) return fail(`This booking is already ${b.status}.`, "state", 409);
  const today = istToday();
  const settings = await getBoostSettings({ fresh: true });
  const now = new Date();
  const by = opts.by || "admin";

  if (action === "reject" || action === "cancel") {
    const set = { status: rule.to, endedAt: now, adminNote: typeof opts.note === "string" ? opts.note.trim().slice(0, 300) : "" };
    if (b.status === "paid") {
      const r = refundFor(b, today, (await unseenTimes([b])).get(String(b._id)));
      Object.assign(set, { refundDue: r.amount, usedDays: r.used });
    }
    const updated = await Boost.findOneAndUpdate({ _id: id, status: b.status }, { $set: set }, { returnDocument: "after" }).lean();
    if (!updated) return fail("This booking just changed. Please reload.", "state", 409);
    if (b.status === "paid") {
      if (b.campaignId) await AdCampaign.deleteOne({ _id: b.campaignId, boostId: b._id });
      clearNearbyCache();
    }
    if (b.status !== "paid" || b.startsOn > today) await refundFree(b); // a free boost that never ran comes back
    return { ok: true, boost: publicBoost(updated, null, today), ...(set.refundDue != null ? { refundDue: set.refundDue } : {}) };
  }

  // approve / paid: the dates must still be ahead, and there must still be room.
  let startsOn = b.startsOn;
  let endsOn = b.endsOn;
  if (opts.startsOn !== undefined && opts.startsOn !== "") {
    const d = dayKey(opts.startsOn);
    if (!d || d < today) return fail("Choose a start day that isn’t in the past", "dates");
    startsOn = d;
    endsOn = endDay(d, b.days);
  }
  if (endsOn < today) return fail("The days this booking asked for have passed. Reject it, or choose a new start day.", "dates", 409);
  if (startsOn < today) return fail("The start day has passed. Choose a new start day (it keeps the same length).", "dates", 409);
  const cand = { type: b.type, areaId: b.areaId, areaKm: b.areaKm ?? null, lat: b.lat, lng: b.lng, startsOn, endsOn };
  // One shop, one booking of a kind at a time: a later one moved onto the days of another would be paid twice and shown once.
  const clash = await Boost.exists({ _id: { $ne: b._id }, shopId: b.shopId, type: b.type, status: { $in: ["approved", "paid"] }, startsOn: { $lte: endsOn }, endsOn: { $gte: startsOn } });
  if (clash) return fail("This shop already has this kind of boost on some of those days. Choose another start day.", "overlap", 409);
  const room = await roomCheck(settings.cfg, cand, { excludeId: b._id });
  if (!room.ok) return fail(fullMessage(room.fullOn), "full", 409);

  const free = b.price === 0;
  const to = action === "approve" && !free ? "approved" : "paid";
  // A banner nobody would see is neither accepted nor started.
  if (b.type === "banner" && !(await adsEnabled())) return fail("All banners are switched off, so this one would not be seen. Switch banners on first (Deals → Ads).", "banners_off", 409);
  // A shop with nothing to show can't start a boost.
  let shop = null;
  if (to === "paid") {
    shop = await Shop.findById(b.shopId).select(SHOP_FIELDS).lean();
    if (shop && !isShopActive(shop)) return fail("This shop is paused or its plan has ended, so customers can’t see it. Renew the plan first, then start the boost.", "plan", 409);
    const ends = shop && activeUntil(shop) ? istToday(new Date(activeUntil(shop))) : null;
    if (ends && ends < startsOn) return fail(`This shop’s plan ends on ${fmtDay(ends)}, before the boost starts. Renew the plan first, then start the boost.`, "plan", 409);
    if (shop?.dealsLimit > 0 && !listable(shop)) return fail("This shop has no place on the map, so customers can’t see it. Set its location first.", "location", 409);
    if (!shop || !(await shownProducts([shop])).get(String(shop._id)).length) return fail("This shop has no product on show, so the boost can’t start. Ask the shop to add one first.", "products", 409);
  }
  const set = { status: to, startsOn, endsOn, ...(action === "approve" ? { approvedAt: now, approvedBy: by } : { ...(b.approvedAt ? {} : { approvedAt: now, approvedBy: by }) }) };
  if (to === "paid") Object.assign(set, { paidAt: now, paidBy: by, payRef: typeof opts.ref === "string" ? opts.ref.trim().slice(0, 60) : "" });
  const updated = await Boost.findOneAndUpdate({ _id: id, status: b.status }, { $set: set }, { returnDocument: "after" }).lean();
  if (!updated) return fail("This booking just changed. Please reload.", "state", 409);
  if (to === "paid") {
    if (updated.type === "banner") {
      try {
        const campaignId = await startBanner(updated);
        await Boost.updateOne({ _id: id }, { $set: { campaignId } });
        updated.campaignId = campaignId;
      } catch (err) {
        console.error("[boost] could not start the banner:", err?.message);
        await Boost.updateOne({ _id: id }, { $set: { status: b.status, startsOn: b.startsOn, endsOn: b.endsOn }, $unset: { paidAt: "", paidBy: "", payRef: "" } });
        return fail("Couldn’t start the banner. Nothing was changed. Please try again.", "start", 500);
      }
    }
    try {
      await keepThroughBoost(shop, updated.endsOn, rulesFor(shop, await getDealsSettings()).price); // shown on every day of the boost
    } catch (err) {
      console.error("[boost] could not keep the products running:", err?.message);
      if (updated.type === "banner") await AdCampaign.deleteOne({ boostId: updated._id });
      await Boost.updateOne({ _id: id }, { $set: { status: b.status, startsOn: b.startsOn, endsOn: b.endsOn }, $unset: { paidAt: "", paidBy: "", payRef: "", campaignId: "" } });
      return fail("Couldn’t keep the shop’s products running. The boost was not started. Please try again.", "start", 500);
    }
    clearNearbyCache();
  }
  return { ok: true, boost: publicBoost(updated, null, today) };
}

/**
 * A shop's name or link name was changed: its bookings, and the banners made from them, follow it (a featured shop and a banner both point at the
 * shop by its link name, so without this they would stop working after a rename).
 */
export async function followShopRename(shop, oldSlug = shop.slug) {
  await connectDB();
  // An ordinary banner pointing at this shop follows the new link name too, or a tap on it would open an empty page.
  if (oldSlug !== shop.slug) {
    const moved = await AdCampaign.updateMany({ "target.kind": "shop", "target.value": oldSlug }, { $set: { "target.value": shop.slug } }, { timestamps: false });
    if (moved.modifiedCount) clearNearbyCache();
  }
  const ids = await Boost.find({ shopId: shop._id }).distinct("_id");
  if (!ids.length) return;
  await Boost.updateMany({ shopId: shop._id }, { $set: { shopName: shop.name, shopSlug: shop.slug } });
  await AdCampaign.updateMany({ boostId: { $in: ids } }, { $set: { "target.value": shop.slug, advertiser: shop.name, title: `Boost: ${shop.name || shop.slug}` } }, { timestamps: false }); // (when a banner was last changed says since when it is paused)
  clearNearbyCache();
}

/**
 * A shop's place on the map was changed: its bookings for an area that are still to run (or running) move with it, and so does
 * the area of the banner made from one. Without this "Sponsored" stays where the shop used to be.
 */
export async function followShopMove(shopId, loc) {
  if (!Number.isFinite(loc?.lat) || !Number.isFinite(loc?.lng)) return;
  await connectDB();
  const open = await Boost.find({ shopId, areaKm: { $ne: null }, status: { $in: ["requested", "approved", "paid"] }, endsOn: { $gte: istToday() } }).select("campaignId").lean();
  if (!open.length) return;
  await Boost.updateMany({ _id: { $in: open.map((b) => b._id) } }, { $set: { lat: loc.lat, lng: loc.lng } });
  const banners = open.map((b) => b.campaignId).filter(Boolean);
  if (banners.length) await AdCampaign.updateMany({ _id: { $in: banners }, area: { $exists: true } }, { $set: { "area.lat": loc.lat, "area.lng": loc.lng } }, { timestamps: false });
  clearNearbyCache();
}

/** The admin's list: bookings with their figures, newest first. `filter`: a status, "attention" (asked or approved, not lapsed) or "all". */
export async function adminBoosts({ filter = "attention", shopId = null, limit = 300 } = {}) {
  await connectDB();
  const today = istToday();
  const q = {};
  if (shopId && mongoose.isValidObjectId(shopId)) q.shopId = shopId;
  if (filter === "attention") Object.assign(q, { status: { $in: OPEN }, endsOn: { $gte: today } }); // one nobody settled before its days passed is "lapsed": it stays under "All"
  else if (filter === "running") Object.assign(q, { status: "paid", endsOn: { $gte: today } });
  else if (["requested", "approved", "paid", "rejected", "cancelled"].includes(filter)) q.status = filter;
  const docs = await Boost.find(q).sort({ createdAt: -1 }).limit(limit).lean();
  const stats = await statsFor(docs);
  // Which shops have no product on show: such a boost has nothing to show, and the admin should know before taking the money.
  const shopIds = [...new Set(docs.filter((b) => ["requested", "approved", "paid"].includes(b.status) && b.endsOn >= today).map((b) => String(b.shopId)))];
  const shops = shopIds.length ? await Shop.find({ _id: { $in: shopIds } }).select("_id dealsLimit status trialEndsAt paidUntil").lean() : [];
  const adsOn = await adsEnabled();
  const paid = docs.filter((b) => b.status === "paid");
  const [shown, hidden, unseen] = await Promise.all([shownProducts(shops), hiddenBanners(docs, today, adsOn), unseenTimes(paid)]);
  const backOf = new Map(paid.map((b) => [String(b._id), refundFor(b, today, unseen.get(String(b._id)))]));
  const shopOf = new Map(shops.map((s) => [String(s._id), s]));
  const planEnds = (shop) => (shop && activeUntil(shop) ? istToday(new Date(activeUntil(shop))) : null);
  return docs.map((b) => ({
    ...publicBoost(b, stats[String(b._id)], today),
    shopId: String(b.shopId),
    shopName: b.shopName || "",
    shopSlug: b.shopSlug || "",
    paidAt: b.paidAt ? b.paidAt.toISOString() : null,
    areaKm: b.areaKm ?? null,
    noProducts: shopIds.includes(String(b.shopId)) && !lastDayOf(shown.get(String(b.shopId))),
    coversTill: lastDayOf(shown.get(String(b.shopId))), // the last day this shop has a product to show
    planEnds: planEnds(shopOf.get(String(b.shopId))), // the shop's own plan: it is not shown after this day
    shopOff: shopOf.has(String(b.shopId)) && !isShopActive(shopOf.get(String(b.shopId))),
    notShown: hidden.get(String(b._id)) || null, // a paid banner customers don't see: "off" | "paused"
    refund: backOf.get(String(b._id)) || null, // what removing it now would give back; after its last day only the days it was not shown
    gone: Boolean(b.shopGone), // the shop was deleted
    refundDue: b.refundDue ?? null,
    usedDays: b.usedDays ?? null,
  }));
}

/** Counts and money for the top of the admin page. */
export async function boostSummary() {
  await connectDB();
  const today = istToday();
  const monthStart = new Date(`${today.slice(0, 7)}-01T00:00:00+05:30`);
  // A boost the admin took off midway still earned the days it ran.
  const earned = { $or: [{ status: "paid" }, { status: "cancelled", refundDue: { $exists: true } }] };
  const kept = { $subtract: ["$price", { $ifNull: ["$refundDue", 0] }] };
  const [counts, running, month, total, empty] = await Promise.all([
    Boost.aggregate([{ $match: { $or: [{ status: { $in: ["paid", "rejected", "cancelled"] } }, { endsOn: { $gte: today } }] } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    Boost.countDocuments({ status: "paid", startsOn: { $lte: today }, endsOn: { $gte: today } }),
    Boost.aggregate([{ $match: { ...earned, paidAt: { $gte: monthStart } } }, { $group: { _id: null, sum: { $sum: kept }, n: { $sum: 1 } } }]),
    Boost.aggregate([{ $match: earned }, { $group: { _id: null, sum: { $sum: kept }, n: { $sum: 1 } } }]),
    runningEmpty(today),
  ]);
  const by = Object.fromEntries(counts.map((c) => [c._id, c.n]));
  // All banners switched off: how many shop banners that hides, or holds up.
  let bannersOff = null;
  if (!(await adsEnabled())) {
    const [paid, waiting] = await Promise.all([Boost.countDocuments({ type: "banner", status: "paid", endsOn: { $gte: today } }), Boost.countDocuments({ type: "banner", status: { $in: ["requested", "approved"] }, endsOn: { $gte: today } })]);
    if (paid || waiting) bannersOff = { paid, waiting };
  }
  return { bannersOff, empty, requested: by.requested || 0, approved: by.approved || 0, running, paidThisMonth: month[0]?.sum || 0, paidCountThisMonth: month[0]?.n || 0, paidTotal: total[0]?.sum || 0, paidCountTotal: total[0]?.n || 0 };
}
