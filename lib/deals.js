import { createHmac } from "node:crypto";
import { revalidateTag, unstable_cache } from "next/cache";
import { cache } from "react";
import { connectDB } from "@/lib/db";
import { distanceKm, DEAL_KINDS, istToday, matchesQuery } from "@/lib/dealsCore";
import { compareShops } from "@/lib/nearbyRank";
import { activeUntil, isShopActive } from "@/lib/shop";
import { SLUG_RE } from "@/lib/shopInput";
import Deal from "@/models/Deal";
import DealTap from "@/models/DealTap";
import Shop from "@/models/Shop";

const SHOP_FIELDS = "name slug logoUrl publicPhone status trialEndsAt paidUntil dealsLimit dealsLocation dealsPhoto";

/** A card as customers get it: without our private `liveUntil`. */
const publicCard = ({ liveUntil, ...card }) => card; // eslint-disable-line no-unused-vars

const hasLocation = (l) => Number.isFinite(l?.lat) && Number.isFinite(l?.lng);

/** What a customer sees of one product. */
export const dealView = (d) => ({
  id: String(d._id),
  name: d.name,
  imageUrl: d.imageUrl || null,
  oldPrice: d.oldPrice ?? null,
  newPrice: d.newPrice ?? null,
  percent: d.percent ?? null,
  category: d.category || null,
  addedAt: d.createdAt ? new Date(d.createdAt).toISOString() : null,
  endsAt: d.endsAt.toISOString(),
});

/** What the owner sees of one product (includes whether the admin hid it). */
export const ownerDeal = (d) => ({ ...dealView(d), hidden: Boolean(d.hidden) });

/** A shop shows in the app only if the admin allowed products, it is live and its location is set. */
const listable = (shop) => Boolean(shop && shop.dealsLimit > 0 && hasLocation(shop.dealsLocation) && isShopActive(shop));

/** The products a shop shows right now: live, not hidden, newest first, and no more than the admin allowed. */
function liveDealsOf(deals, shop) {
  return deals
    .filter((d) => !d.hidden && d.endsAt >= new Date())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, shop.dealsLimit);
}

function shopCard(shop, deals, from) {
  const loc = shop.dealsLocation;
  const dist = from ? distanceKm(from, loc) : null;
  const best = deals.reduce((m, d) => Math.max(m, d.percent || 0), 0);
  return {
    slug: shop.slug,
    name: shop.name,
    logoUrl: shop.logoUrl || null,
    photoUrl: shop.dealsPhoto || null,
    phone: shop.publicPhone || null,
    area: loc.area || "",
    address: loc.address || "",
    lat: loc.lat,
    lng: loc.lng,
    distanceKm: dist == null ? null : Math.round(dist * 100) / 100,
    bestPercent: best || null,
    liveUntil: activeUntil(shop), // when the shop's own trial / paid period ends (null: no end date); the cached copy is dropped after it
    deals: deals.map(dealView),
  };
}

/**
 * Shops with live discounted products, nearest first when the customer's position is known.
 * `q` narrows by area / shop / product words. The customer's position is only used for this answer; nothing is stored.
 */
export async function getNearby({ lat, lng, q = "", limit = 300, internal = false }) {
  await connectDB();
  const now = new Date();
  const from = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  const live = await Deal.find({ endsAt: { $gte: now }, hidden: { $ne: true } }).select("shopId name imageUrl oldPrice newPrice percent category endsAt hidden createdAt").sort({ createdAt: -1 }).limit(5000).lean();
  if (!live.length) return [];
  const byShop = new Map();
  for (const d of live) {
    const k = String(d.shopId);
    if (!byShop.has(k)) byShop.set(k, []);
    byShop.get(k).push(d);
  }
  const shops = await Shop.find({ _id: { $in: [...byShop.keys()] }, dealsLimit: { $gt: 0 } }).select(SHOP_FIELDS).lean();
  const cards = [];
  for (const shop of shops) {
    if (!listable(shop)) continue;
    const deals = liveDealsOf(byShop.get(String(shop._id)), shop);
    if (!deals.length) continue;
    if (!matchesQuery(q, shop.name, shop.dealsLocation.area, shop.dealsLocation.address, deals.map((d) => d.name))) continue;
    cards.push(shopCard(shop, deals, from));
  }
  // With a position: nearest first (the caller asked for distance). Without: daily essentials first, as the app shows them.
  cards.sort((a, b) => (from ? (a.distanceKm ?? 0) - (b.distanceKm ?? 0) : 0) || compareShops(a, b));
  // `liveUntil` (when the shop's plan ends) is for our own cache only: customers never see it.
  return cards.slice(0, limit).map((c) => (internal ? c : publicCard(c)));
}

async function loadShopDeals(key) {
  await connectDB();
  const shop = await Shop.findOne({ slug: key }).select(SHOP_FIELDS).lean();
  if (!listable(shop)) return null;
  const deals = liveDealsOf(await Deal.find({ shopId: shop._id, endsAt: { $gte: new Date() }, hidden: { $ne: true } }).lean(), shop);
  return deals.length ? shopCard(shop, deals, null) : null;
}

// The customer list and shop pages are the same for everyone, so they are kept for a short while (Vercel's shared data
// cache) instead of asking the database on every open: no waiting for a cold database connection either.
// Owner and admin changes clear it at once (clearNearbyCache); otherwise it is at most half a minute old.
export const NEARBY_TAG = "nearby";
const NEARBY_SECONDS = 30;
export const clearNearbyCache = () => {
  try {
    revalidateTag(NEARBY_TAG, { expire: 0 });
  } catch {}
};

/** What the cache may have kept past a product's end: drop those products, and a shop left with none. */
const stillLive = (card, now = Date.now()) => {
  if (card.liveUntil && new Date(card.liveUntil).getTime() <= now) return null; // the shop's own plan ended while this copy was kept
  const deals = card.deals.filter((d) => new Date(d.endsAt).getTime() >= now);
  if (!deals.length) return null;
  if (deals.length === card.deals.length) return publicCard(card);
  return publicCard({ ...card, deals, bestPercent: deals.reduce((m, d) => Math.max(m, d.percent || 0), 0) || null });
};

const nearbyAll = unstable_cache(() => getNearby({ lat: null, lng: null, q: "", internal: true }), ["nearby-all-v2"], { revalidate: NEARBY_SECONDS, tags: [NEARBY_TAG] });

/** Every shop with live products (no position, no search): the list the app shows. Cached. */
export async function getNearbyCached() {
  const all = await nearbyAll();
  const now = Date.now();
  return all.map((c) => stillLive(c, now)).filter(Boolean);
}

/** One shop's page in the app (or null when it has nothing to show). Cached per shop. */
export const getShopDeals = cache(async (slug) => {
  const key = String(slug).toLowerCase();
  if (key.length > 60 || !SLUG_RE.test(key)) return null;
  const card = await unstable_cache(() => loadShopDeals(key), ["nearby-shop", key], { revalidate: NEARBY_SECONDS, tags: [NEARBY_TAG] })();
  return card ? stillLive(card) : null;
});

const idHash = (v) => createHmac("sha256", process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || "dev-secret").update(`deals:${v}`).digest("base64url").slice(0, 22);

/** Count one tap: once per person per day per kind. `who` is the app's random id or, failing that, the network. */
export async function recordTap({ slug, kind, who }) {
  if (!DEAL_KINDS.includes(kind) || typeof slug !== "string" || !who) return false;
  await connectDB();
  const shop = await Shop.findOne({ slug: slug.toLowerCase() }).select("_id dealsLimit").lean();
  if (!shop || !(shop.dealsLimit > 0)) return false;
  const day = istToday();
  const _id = `${shop._id}:${day}:${kind}:${idHash(who)}`;
  await DealTap.updateOne({ _id }, { $setOnInsert: { shopId: shop._id, day, kind, createdAt: new Date(), purgeAt: new Date(Date.now() + 400 * 86400e3) } }, { upsert: true }).catch((e) => {
    if (e?.code !== 11000) throw e;
  });
  return true;
}

/**
 * Taps per shop since a day (or all time): { [shopId]: { open, directions, call } }.
 * One tap record per person per day per kind adds up, and the admin page asks three times (7 days, 30 days, all time), so the answer
 * is kept for 5 minutes instead of counting every record on every page view.
 */
const tapTotalsCached = unstable_cache(
  async (fromDay) => {
    await connectDB();
    const rows = await DealTap.aggregate([{ $match: fromDay ? { day: { $gte: fromDay } } : {} }, { $group: { _id: { s: "$shopId", k: "$kind" }, n: { $sum: 1 } } }]);
    const out = {};
    for (const r of rows) (out[String(r._id.s)] ||= { open: 0, directions: 0, call: 0 })[r._id.k] = r.n;
    return out;
  },
  ["deal-tap-totals-v1"],
  { revalidate: 300 }
);
export const tapTotals = (fromDay) => tapTotalsCached(fromDay || "");
