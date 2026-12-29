import { createHmac } from "node:crypto";
import { revalidateTag, unstable_cache } from "next/cache";
import { after } from "next/server";
import { cache } from "react";
import { clearBodyMemo } from "@/lib/bodyMemo";
import { connectDB } from "@/lib/db";
import { AREA_SIZES, boxAround, cellCenter, GLOBAL_SIZE, MAX_CANDIDATES, nearestFirst, SEARCH_SIZE, BOX_STEPS, searchWord } from "@/lib/dealsArea";
import { distanceKm, DEAL_CATEGORY_IDS, DEAL_KINDS, EXTRA_CATEGORIES, istToday, matchesQuery } from "@/lib/dealsCore";
import { compareShops } from "@/lib/nearbyRank";
import { getOpts } from "@/lib/nearbyOpts";
import { looksLikeVeg } from "@/lib/vegCore";
import { proofFields } from "@/lib/nearbyProof";
import { activeUntil, isShopActive } from "@/lib/shop";
import { SLUG_RE } from "@/lib/shopInput";
import Deal from "@/models/Deal";
import DealTap from "@/models/DealTap";
import Shop from "@/models/Shop";

const SHOP_FIELDS = "name slug logoUrl publicPhone status trialEndsAt paidUntil dealsLimit dealsLocation dealsPhoto dealsHours dealsVegShop dealsLandmark dealsEntrance dealsGuideHidden";

/** A card as customers get it: without our private `liveUntil`. */
const publicCard = ({ liveUntil, _id, ...card }) => card; // eslint-disable-line no-unused-vars

/** A card without the lines about today (lib/nearbyProof.js): a copy may be from yesterday. */
const noProof = ({ going, popular, ...card }) => card; // eslint-disable-line no-unused-vars

const hasLocation = (l) => Number.isFinite(l?.lat) && Number.isFinite(l?.lng);

// Footwear, Bags and Jewellery are separate chips only while the admin's "New category chips" switch is on. While it is off, customers
// see those products under Fashion, exactly as before the switch existed (a product keeps its own type in the database).
const EXTRA_IDS = EXTRA_CATEGORIES.map((c) => c.id);
const foldCat = (category, fold) => (fold && EXTRA_IDS.includes(category) ? "fashion" : category);
const foldNow = async () => !(await getOpts()).newChips;

/** What a customer sees of one product. `fold`: show the three extra types as Fashion (the switch is off). */
export const dealView = (d, vegShop = false, fold = false) => ({
  id: String(d._id),
  name: d.name,
  imageUrl: d.imageUrl || null,
  oldPrice: d.oldPrice ?? null,
  newPrice: d.newPrice ?? null,
  percent: d.percent ?? null,
  category: foldCat(d.category, fold) || (vegShop || looksLikeVeg(d.name) ? "vegetables" : null), // a product with no type is filed under Vegetables when its name is plainly one or the shop is a vegetable shop (lib/vegCore.js)
  addedAt: d.createdAt ? new Date(d.createdAt).toISOString() : null,
  endsAt: d.endsAt.toISOString(),
});

/** What the owner sees of one product (includes whether the admin hid it). */
export const ownerDeal = (d) => ({ ...dealView(d), category: d.category || null, hidden: Boolean(d.hidden) }); // the owner sees the type he chose, not the one we guessed

/** A shop shows in the app only if the admin allowed products, it is live and its location is set. */
export const listable = (shop) => Boolean(shop && shop.dealsLimit > 0 && hasLocation(shop.dealsLocation) && isShopActive(shop));

/** The products a shop shows right now: live, not hidden, newest first, and no more than the admin allowed. */
function liveDealsOf(deals, shop) {
  return deals
    .filter((d) => !d.hidden && d.endsAt >= new Date())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, shop.dealsLimit);
}

function shopCard(shop, deals, from, fold = false) {
  const loc = shop.dealsLocation;
  const dist = from ? distanceKm(from, loc) : null;
  const best = deals.reduce((m, d) => Math.max(m, d.percent || 0), 0);
  return {
    _id: shop._id, // only to count today's taps; removed before the card leaves (publicCard)
    slug: shop.slug,
    name: shop.name,
    logoUrl: shop.logoUrl || null,
    photoUrl: shop.dealsPhoto || null,
    phone: shop.publicPhone || null,
    ...(shop.dealsGuideHidden ? {} : { ...(shop.dealsLandmark ? { landmark: shop.dealsLandmark } : {}), ...(shop.dealsEntrance ? { entranceUrl: shop.dealsEntrance } : {}) }), // the walk preview's extras (only when filled and not hidden by the admin)
    area: loc.area || "",
    address: loc.address || "",
    lat: loc.lat,
    lng: loc.lng,
    distanceKm: dist == null ? null : Math.round(dist * 100) / 100,
    hours: shop.dealsHours?.open && shop.dealsHours?.close ? { o: shop.dealsHours.open, c: shop.dealsHours.close, x: Number.isInteger(shop.dealsHours.closedDay) ? shop.dealsHours.closedDay : null } : null, // opening hours (optional)
    bestPercent: best || null,
    ...(shop.dealsVegShop ? { veg: true } : {}), // only for the morning vegetable notification
    liveUntil: activeUntil(shop), // when the shop's own trial / paid period ends (null: no end date); the cached copy is dropped after it
    deals: deals.map((d) => dealView(d, shop.dealsVegShop, fold)),
  };
}

const DEAL_FIELDS = "shopId name imageUrl oldPrice newPrice percent category endsAt hidden createdAt";
const LIVE_DEALS = () => ({ endsAt: { $gte: new Date() }, hidden: { $ne: true } });

/** Cards from shops and their live products: only shops that may be listed and still have a product, each with `from`'s distance. */
function buildCards(shops, deals, from, keep = null, fold = false) {
  const byShop = new Map();
  for (const d of deals) {
    const k = String(d.shopId);
    if (!byShop.has(k)) byShop.set(k, []);
    byShop.get(k).push(d);
  }
  const cards = [];
  for (const shop of shops) {
    if (!listable(shop)) continue;
    const own = liveDealsOf(byShop.get(String(shop._id)) || [], shop);
    if (!own.length) continue;
    const card = shopCard(shop, own, from, fold);
    if (keep && !keep(card)) continue;
    cards.push(card);
  }
  return cards;
}

/** Today's direction requests and calls per shop, put on the cards (only when big enough to say, see lib/nearbyProof.js). One grouped query. */
async function attachProof(cards) {
  if (!cards.length) return cards;
  try {
    const rows = await DealTap.aggregate([
      { $match: { day: istToday(), kind: { $in: ["directions", "call"] }, shopId: { $in: cards.map((c) => c._id) } } },
      { $group: { _id: { s: "$shopId", k: "$kind" }, n: { $sum: 1 } } },
    ]);
    const by = new Map();
    for (const r of rows) (by.get(String(r._id.s)) || by.set(String(r._id.s), {}).get(String(r._id.s)))[r._id.k] = r.n;
    for (const c of cards) Object.assign(c, proofFields(by.get(String(c._id))?.directions, by.get(String(c._id))?.call));
  } catch {
    // the lines are a bonus: a counting hiccup must never stop the list
  }
  return cards;
}

const dealsOf = (ids) => (ids.length ? Deal.find({ shopId: { $in: ids }, ...LIVE_DEALS() }).select(DEAL_FIELDS).lean() : []);

/** The shops that may be listed inside a box (degrees) around a centre, nearest to the centre first, at most MAX_CANDIDATES. */
async function shopsInBox(center, deg) {
  const b = boxAround(center, deg);
  const found = await Shop.find({ dealsLimit: { $gt: 0 }, "dealsLocation.lat": { $gte: b.latMin, $lte: b.latMax }, "dealsLocation.lng": { $gte: b.lngMin, $lte: b.lngMax } })
    .select(SHOP_FIELDS)
    .limit(MAX_CANDIDATES * 3)
    .lean();
  const ok = found.filter(listable).map((s) => ({ s, lat: s.dealsLocation.lat, lng: s.dealsLocation.lng, name: s.name }));
  return nearestFirst(ok, center).slice(0, MAX_CANDIDATES).map((x) => x.s);
}

/**
 * The `n` shops nearest to the centre of a square that have live products, nearest first. The look-out widens (BOX_STEPS) until enough
 * shops are found, so a quiet suburb still gets its nearest shops and a busy market is never cut by a city-wide limit.
 * `keep(card)` narrows further (a product type). Every shop it returns carries its distance from the centre.
 */
export async function getNearbyArea({ cx, cy, n = AREA_SIZES[0], keep = null }) {
  await connectDB();
  const center = cellCenter({ cx, cy });
  const fold = await foldNow();
  let cards = [];
  for (const deg of BOX_STEPS) {
    const shops = await shopsInBox(center, deg);
    cards = buildCards(shops, await dealsOf(shops.map((s) => s._id)), center, keep, fold);
    if (cards.length >= n) break;
  }
  cards = await attachProof(nearestFirst(cards, center).slice(0, n));
  return cards.map(publicCard);
}

/**
 * The city-wide list shown before the customer shares a position: the best shops first (daily essentials, then the bigger discounts).
 * Built from the newest products, so it stays cheap however many shops join; the area lists and search reach everything.
 */
export async function getNearbyGlobal({ n = GLOBAL_SIZE } = {}) {
  await connectDB();
  const live = await Deal.find(LIVE_DEALS()).select(DEAL_FIELDS).sort({ createdAt: -1 }).limit(20000).lean();
  if (!live.length) return [];
  const ids = [...new Set(live.map((d) => String(d.shopId)))];
  const shops = await Shop.find({ _id: { $in: ids }, dealsLimit: { $gt: 0 } }).select(SHOP_FIELDS).lean();
  const cards = await attachProof(buildCards(shops, live, null, null, await foldNow()).sort(compareShops).slice(0, n));
  return cards.map(publicCard);
}

/**
 * A search over EVERY shop: words (all must be found in the shop's name, area, address or product names) and/or one product type.
 * With a square it is ordered nearest first, otherwise best first. Only the square's centre is used, never an exact position.
 */
export async function getNearbySearch({ q = "", category = "", under = null, cell = null, n = SEARCH_SIZE }) {
  await connectDB();
  const center = cell ? cellCenter(cell) : null;
  const word = searchWord(q);
  const fold = await foldNow();
  const cat = DEAL_CATEGORY_IDS.includes(category) ? foldCat(category, fold) : "";
  if (!word && !cat && under == null) return center ? getNearbyArea({ ...cell, n }) : getNearbyGlobal({ n });
  const hasCat = (c) => !cat || c.deals.some((d) => d.category === cat);
  const hasPrice = (c) => under == null || c.deals.some((d) => (!cat || d.category === cat) && d.newPrice != null && d.newPrice <= under);
  const keep = (c) => hasCat(c) && hasPrice(c) && matchesQuery(q, c.name, c.area, c.address, c.deals.map((d) => d.name));
  if (!word && center) return getNearbyArea({ ...cell, n, keep });
  // Ask the database for the shops whose own text, or a live product's name, has the word; every word is then checked on each card.
  const rx = word ? new RegExp(word, "i") : null;
  const dealFind = { ...LIVE_DEALS(), ...(rx ? { name: rx } : {}), ...(under != null ? { newPrice: { $lte: under } } : {}), ...(cat === "vegetables" ? { category: { $in: ["vegetables", "", null] } } : cat === "fashion" && fold ? { category: { $in: ["fashion", ...EXTRA_IDS] } } : cat ? { category: cat } : {}) }; // vegetables: also products with no type (the cards decide by name / vegetable shop)
  const fromDeals = await Deal.find(dealFind).select("shopId").limit(4000).lean();
  const ids = new Set(fromDeals.map((d) => String(d.shopId)));
  if (rx) {
    const byText = await Shop.find({ dealsLimit: { $gt: 0 }, $or: [{ name: rx }, { "dealsLocation.area": rx }, { "dealsLocation.address": rx }] }).select("_id").limit(2000).lean();
    for (const s of byText) ids.add(String(s._id));
  }
  const list = [...ids].slice(0, 3000);
  if (!list.length) return [];
  const shops = await Shop.find({ _id: { $in: list }, dealsLimit: { $gt: 0 } }).select(SHOP_FIELDS).lean();
  let cards = buildCards(shops, await dealsOf(shops.map((s) => s._id)), center, keep, fold);
  cards = center ? nearestFirst(cards, center) : cards.sort(compareShops);
  return (await attachProof(cards.slice(0, n))).map(publicCard);
}

/** How many products customers can see now, by the type they see them under (for the admin's Behaviour page). */
export async function liveCategoryCounts() {
  await connectDB();
  const live = await Deal.find(LIVE_DEALS()).select(DEAL_FIELDS).limit(20000).lean();
  if (!live.length) return {};
  const shops = await Shop.find({ _id: { $in: [...new Set(live.map((d) => String(d.shopId)))] }, dealsLimit: { $gt: 0 } }).select(SHOP_FIELDS).lean();
  const out = {};
  for (const c of buildCards(shops, live, null, null, await foldNow())) for (const d of c.deals) if (d.category) out[d.category] = (out[d.category] || 0) + 1;
  return out;
}

async function loadShopDeals(key) {
  await connectDB();
  const shop = await Shop.findOne({ slug: key }).select(SHOP_FIELDS).lean();
  if (!listable(shop)) return null;
  const deals = liveDealsOf(await Deal.find({ shopId: shop._id, endsAt: { $gte: new Date() }, hidden: { $ne: true } }).lean(), shop);
  return deals.length ? (await attachProof([shopCard(shop, deals, null, await foldNow())]))[0] : null;
}

/** The cards of these shops (by link name), the way the list has them (still with the private bits the cache needs). A shop that can't be listed, or has no live product, is left out. */
export async function loadShopCardsBySlug(slugs) {
  const list = [...new Set((slugs || []).filter((x) => typeof x === "string" && SLUG_RE.test(x)))].slice(0, 200);
  if (!list.length) return [];
  await connectDB();
  const shops = await Shop.find({ slug: { $in: list }, dealsLimit: { $gt: 0 } }).select(SHOP_FIELDS).lean();
  return attachProof(buildCards(shops, await dealsOf(shops.map((s) => s._id)), null, null, await foldNow()));
}

// Lists are read from the database itself. The network keeps each answer for everyone (listCacheSeconds in lib/economyCore.js), so few customers
// get as far as this, and nothing else is saved in between: such a copy was written again at almost every read, and the hosting plan counts
// every write. What is saved carries this tag: the home pages (components/NearbyHome.jsx) and the copies of shop pages put aside below.
export const NEARBY_TAG = "nearby";

/**
 * After a vendor's own change: the lists are built again. What is saved is left alone (the home page to its half hour, PAGE_SECONDS in
 * lib/economyCore.js): vendors change things all day, and every rebuild uses up the month's allowance. Phones ask for the list themselves.
 */
export const clearNearbyLists = () => clearBodyMemo();

/** After the admin's change (a product hidden, a shop paused, a banner): the lists, and everything saved, so it shows everywhere at once. */
export const clearNearbyCache = () => {
  clearNearbyLists();
  try {
    revalidateTag(NEARBY_TAG, { expire: 0 });
  } catch {}
};

/** As it is after being saved or sent (ids and dates as text). */
export const plain = (v) => JSON.parse(JSON.stringify(v));

/** What may have ended since a copy was made: drop those products, and a shop left with none. */
const stillLive = (card, now = Date.now()) => {
  if (card.liveUntil && new Date(card.liveUntil).getTime() <= now) return null; // the shop's own plan ended while this copy was kept
  const deals = card.deals.filter((d) => new Date(d.endsAt).getTime() >= now);
  if (!deals.length) return null;
  if (deals.length === card.deals.length) return publicCard(card);
  return publicCard({ ...card, deals, bestPercent: deals.reduce((m, d) => Math.max(m, d.percent || 0), 0) || null });
};

/** A card made a little while ago, as a customer may have it now (a product that ended is dropped; null when the shop has nothing left to show). */
export const liveCard = (card) => stillLive(card);

// One copy of each shop's page is put aside, renewed at most once a day, only for when the database doesn't answer. With a card: puts it
// aside if there is no copy from the last day. Without: gives the copy (an error when there is none).
const asideCopy = (slug, card) =>
  unstable_cache(
    async () => {
      if (!card) throw new Error("no copy of this shop was put aside");
      return card;
    },
    ["nearby-shop-aside-v1", slug],
    { revalidate: 86400, tags: [NEARBY_TAG] }
  )();

/** One shop's page in the app (or null when it has nothing to show), read as it is now. */
export const getShopDeals = cache(async (slug) => {
  const key = String(slug).toLowerCase();
  if (key.length > 60 || !SLUG_RE.test(key)) return null;
  try {
    const card = plain(await loadShopDeals(key));
    if (!card) return null;
    after(() => asideCopy(key, card).catch(() => {})); // once the customer has their page
    return stillLive(card);
  } catch (err) {
    const card = await asideCopy(key).catch(() => null);
    if (!card) throw err;
    console.error("[nearby] the database didn't answer, so a shop's page is shown from the copy put aside:", err?.message);
    return stillLive({ ...noProof(card), aside: true }); // an older copy: it can't say that a product is gone
  }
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
    for (const r of rows) (out[String(r._id.s)] ||= { open: 0, directions: 0, call: 0, arrived: 0 })[r._id.k] = r.n;
    return out;
  },
  ["deal-tap-totals-v1"],
  { revalidate: 300 }
);
export const tapTotals = (fromDay) => tapTotalsCached(fromDay || "");
