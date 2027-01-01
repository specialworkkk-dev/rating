import { createHmac } from "node:crypto";
import { revalidateTag, unstable_cache } from "next/cache";
import { after } from "next/server";
import { cache } from "react";
import { clearBodyMemo } from "@/lib/bodyMemo";
import { bulkUpsert } from "@/lib/bulk";
import { connectDB } from "@/lib/db";
import { AREA_SIZES, cellCenter, FARTHEST, GLOBAL_SIZE, nearestFirst, otherWords, SEARCH_SIZE, searchWord, wholeWords } from "@/lib/dealsArea";
import { distanceKm, DEAL_CATEGORY_IDS, DEAL_KINDS, EXTRA_CATEGORIES, istToday, queryWords } from "@/lib/dealsCore";
import { compareShops, TIER_OF } from "@/lib/nearbyRank";
import { getOpts } from "@/lib/nearbyOpts";
import { hereToday, soldLast, soldToday } from "@/lib/todayCore";
import { looksLikeVeg } from "@/lib/vegCore";
import { filterShops } from "@/lib/nearbyUi";
import { proofFields } from "@/lib/nearbyProof";
import { cardLevels, matchGroup } from "@/lib/searchRank";
import { activeUntil, isShopActive } from "@/lib/shop";
import { SLUG_RE } from "@/lib/shopInput";
import { ringsOf, shopsByDistance } from "@/lib/shopsAround";
import Deal from "@/models/Deal";
import DealTap from "@/models/DealTap";
import Shop from "@/models/Shop";

const SHOP_FIELDS = "name slug logoUrl publicPhone status trialEndsAt paidUntil dealsLimit dealsLocation dealsPhoto dealsHours dealsVegShop dealsLandmark dealsEntrance dealsGuideHidden";

/** A card as customers get it: without our private `liveUntil`. */
export const publicCard = ({ liveUntil, _id, ...card }) => card; // eslint-disable-line no-unused-vars

/** A card without the lines about today (lib/nearbyProof.js): a copy may be from yesterday. */
const noProof = ({ going, popular, ...card }) => card; // eslint-disable-line no-unused-vars

const hasLocation = (l) => Number.isFinite(l?.lat) && Number.isFinite(l?.lng);

// Footwear, Bags and Jewellery are separate chips only while the admin's "New category chips" switch is on. While it is off, customers
// see those products under Fashion, exactly as before the switch existed (a product keeps its own type in the database).
const EXTRA_IDS = EXTRA_CATEGORIES.map((c) => c.id);
export const foldCat = (category, fold) => (fold && EXTRA_IDS.includes(category) ? "fashion" : category);
/**
 * What the admin's switches let customers see: { fold (the three extra types as Fashion), sold ("Sold out today"), here ("Location updated
 * today") }. The same object every time for the same switches, so two can be compared with ===.
 */
export const viewNow = async () => {
  const { newChips, soldOut, lariHere } = await getOpts();
  const key = `${!newChips}|${Boolean(soldOut)}|${Boolean(lariHere)}`;
  if (!views.has(key)) views.set(key, Object.freeze({ fold: !newChips, sold: Boolean(soldOut), here: Boolean(lariHere) }));
  return views.get(key);
};
const views = new Map();
const PLAIN = Object.freeze({ fold: false, sold: false, here: false });

/** What a customer sees of one product. `view`: what the switches allow (viewNow). */
export const dealView = (d, vegShop = false, view = PLAIN) => ({
  id: String(d._id),
  name: d.name,
  imageUrl: d.imageUrl || null,
  oldPrice: d.oldPrice ?? null,
  newPrice: d.newPrice ?? null,
  percent: d.percent ?? null,
  category: foldCat(d.category, view.fold) || (vegShop || looksLikeVeg(d.name) ? "vegetables" : null), // a product with no type is filed under Vegetables when its name is plainly one or the shop is a vegetable shop (lib/vegCore.js)
  addedAt: d.createdAt ? new Date(d.createdAt).toISOString() : null,
  endsAt: d.endsAt.toISOString(),
  ...(view.sold && soldToday(d) ? { soldOn: d.soldOn } : {}), // the day itself, not yes or no: a page kept overnight must not say it any more
});

/** What the owner sees of one product (includes whether the admin hid it). */
export const ownerDeal = (d) => ({ ...dealView(d), category: d.category || null, hidden: Boolean(d.hidden), ...(soldToday(d) ? { soldOn: d.soldOn } : {}) }); // the owner sees the type he chose, not the one we guessed

/** A shop shows in the app only if the admin allowed products, it is live and its location is set. */
export const listable = (shop) => Boolean(shop && shop.dealsLimit > 0 && hasLocation(shop.dealsLocation) && isShopActive(shop));

/** The products a shop shows right now: live, not hidden, newest first, and no more than the admin allowed. */
function liveDealsOf(deals, shop) {
  return deals
    .filter((d) => !d.hidden && d.endsAt >= new Date())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, shop.dealsLimit);
}

function shopCard(shop, deals, from, view = PLAIN) {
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
    ...(view.here && hereToday(loc.hereAt) ? { hereAt: new Date(loc.hereAt).toISOString() } : {}),
    deals: soldLast(deals.map((d) => dealView(d, shop.dealsVegShop, view))),
  };
}

const DEAL_FIELDS = "shopId name imageUrl oldPrice newPrice percent category endsAt hidden createdAt soldOn";
export const LIVE_DEALS = () => ({ endsAt: { $gte: new Date() }, hidden: { $ne: true } });

/** Cards from shops and their live products: only shops that may be listed and still have a product, each with `from`'s distance. */
function buildCards(shops, deals, from, keep = null, view = PLAIN) {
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
    const card = shopCard(shop, own, from, view);
    if (keep && !keep(card)) continue;
    cards.push(card);
  }
  return cards;
}

/** Today's direction requests and calls of these shops, as the fields for their cards (only when big enough to say, see lib/nearbyProof.js): Map(shop id -> fields). One grouped query. */
export async function proofOf(ids) {
  const out = new Map();
  if (!ids.length) return out;
  try {
    const rows = await DealTap.aggregate([
      { $match: { day: istToday(), kind: { $in: ["directions", "call"] }, shopId: { $in: ids } } },
      { $group: { _id: { s: "$shopId", k: "$kind" }, n: { $sum: 1 } } },
    ]);
    const by = new Map();
    for (const r of rows) (by.get(String(r._id.s)) || by.set(String(r._id.s), {}).get(String(r._id.s)))[r._id.k] = r.n;
    for (const [id, n] of by) out.set(id, proofFields(n.directions, n.call));
  } catch {
    // the lines are a bonus: a counting hiccup must never stop the list
  }
  return out;
}
async function attachProof(cards) {
  const by = await proofOf(cards.map((c) => c._id));
  for (const c of cards) Object.assign(c, by.get(String(c._id)));
  return cards;
}

const dealsOf = (ids) => (ids.length ? Deal.find({ shopId: { $in: ids }, ...LIVE_DEALS() }).select(DEAL_FIELDS).lean() : []);

/** Cards of these shops (as lib/shopsAround.js gives them), in the same order. All of a shop's live products are read, not only the ones searched for: they decide what the card says. */
async function cardsOf(list, { center = null, keep = null, view }) {
  const ids = list.map((x) => x.id);
  const [shops, deals] = await Promise.all([Shop.find({ _id: { $in: ids }, dealsLimit: { $gt: 0 } }).select(SHOP_FIELDS).lean(), dealsOf(ids)]);
  const by = new Map(shops.map((s) => [String(s._id), s]));
  return buildCards(list.map((x) => by.get(x.id)).filter(Boolean), deals, center, keep, view);
}

/**
 * The first `n` cards of shops that come in order (lists of them, one after another), reading only as many as it takes. Shops without a live
 * product, or that `keep(card)` refuses, are passed over, so there are fewer than `n` only when there really are no more.
 */
async function collect(lists, n, how) {
  const cards = [];
  let waiting = [];
  let asked = 0;
  const read = async (some) => {
    const missing = n - cards.length;
    const share = asked ? Math.max(0.05, cards.length / asked) : 1; // how many of the shops read so far were good: when few are, read more at a time
    const size = Math.min(400, Math.max(50, Math.ceil((missing / share) * 1.3)));
    if (some && waiting.length < missing) return false; // these alone can't fill the list: ask together with the next ones
    if (!waiting.length) return false;
    cards.push(...(await cardsOf(waiting.slice(0, size), how)));
    asked += Math.min(size, waiting.length);
    waiting = waiting.slice(size);
    return true;
  };
  for await (const list of lists) {
    waiting.push(...list);
    while (cards.length < n && (await read(true)));
    if (cards.length >= n) break;
  }
  while (cards.length < n && (await read(false)));
  return cards.slice(0, n);
}

/** Finished cards for the customer: with today's numbers, without the private parts. */
const finish = async (cards) => (await attachProof(cards)).map(publicCard);

/**
 * The `n` shops nearest to the centre of a square that have live products, nearest first. The look-out widens until enough shops are found, so
 * a quiet suburb still gets its nearest shops and a busy market is never cut by a limit. Every shop it returns carries its distance from the centre.
 */
export async function getNearbyArea({ cx, cy, n = AREA_SIZES[0] }) {
  await connectDB();
  const center = cellCenter({ cx, cy });
  return finish(await collect(ringsOf(center, { ok: listable }), n, { center, view: await viewNow() }));
}

// Everything there is to search, for lib/nearbySearch.js (it keeps it in memory while many people search).
export const shopsForSearch = () => Shop.find({ dealsLimit: { $gt: 0 } }).select(SHOP_FIELDS).lean();
export const dealsForSearch = () => Deal.find(LIVE_DEALS()).select(DEAL_FIELDS).batchSize(5000).lean();
export const toCards = (shops, deals, view) => buildCards(shops, deals, null, null, view);

const NEWEST = 20_000;

/**
 * The city-wide list shown before the customer shares a position: the best shops first (daily essentials, then the bigger discounts).
 * Built from the newest products, so it stays cheap however many shops join; the area lists and search reach everything.
 */
export async function getNearbyGlobal({ n = GLOBAL_SIZE } = {}) {
  await connectDB();
  const live = await Deal.find(LIVE_DEALS()).select(DEAL_FIELDS).sort({ createdAt: -1 }).limit(NEWEST).lean();
  if (!live.length) return [];
  const ids = [...new Set(live.map((d) => String(d.shopId)))];
  const shops = await Shop.find({ _id: { $in: ids }, dealsLimit: { $gt: 0 } }).select(SHOP_FIELDS).lean();
  const view = await viewNow();
  let cards = buildCards(shops, live, null, null, view).sort(compareShops).slice(0, n);
  // There are more products than were read: the chosen shops may have older ones as well, and a card always holds all of a shop's.
  if (live.length === NEWEST) cards = (await cardsOf(cards.map((c) => ({ id: String(c._id) })), { view })).sort(compareShops);
  return finish(cards);
}

// ---- search ----
// What the database is asked: { deal: which live products, text: a word the shop's own name, area or address has (or null) }. A shop is found by either.
const MANY_DEALS = 4000; // up to this many products (and shops by their own text) are fetched outright; for anything more common the shops are gone through in order
const MANY_SHOPS = 2000;
const byText = (rx) => ({ dealsLimit: { $gt: 0 }, $or: [{ name: rx }, { "dealsLocation.area": rx }, { "dealsLocation.address": rx }] });

/** Every shop it finds, as a Set of ids; null when there are too many to fetch outright. */
async function probe({ deal, text }) {
  const [deals, shops] = await Promise.all([
    Deal.find(deal).select("shopId -_id").limit(MANY_DEALS + 1).lean(),
    text ? Shop.find(byText(text)).select("_id").limit(MANY_SHOPS + 1).lean() : [],
  ]);
  if (deals.length > MANY_DEALS || shops.length > MANY_SHOPS) return null;
  return new Set([...deals.map((d) => String(d.shopId)), ...shops.map((s) => String(s._id))]);
}

/** Of these shops, the ones that every one of the filters finds: a Set of ids. */
async function foundAmong(ids, filters) {
  let left = ids;
  for (const { deal, text } of filters) {
    if (!left.length) break;
    const [a, b] = await Promise.all([Deal.distinct("shopId", { ...deal, shopId: { $in: left } }), text ? Shop.distinct("_id", { ...byText(text), _id: { $in: left } }) : []]);
    left = [...new Set([...a, ...b].map(String))];
  }
  return new Set(left.map(String));
}

/** All the shops there are that every one of the filters finds. After the first one, those with a text are words: they are looked for together in one go. */
async function foundAnywhere([main, ...others]) {
  const words = others.filter((f) => f.text).map((f) => f.text);
  const any = words.length ? new RegExp(words.map((rx) => `(?:${rx.source})`).join("|"), "i") : null;
  const has = Object.fromEntries(words.map((rx, i) => [`w${i}`, { $max: { $regexMatch: { input: "$name", regex: rx } } }]));
  const [deals, named, withWords, namedWords, ...plain] = await Promise.all([
    Deal.distinct("shopId", main.deal),
    main.text ? Shop.distinct("_id", byText(main.text)) : [],
    any ? Deal.aggregate([{ $match: { ...LIVE_DEALS(), name: any } }, { $group: { _id: "$shopId", ...has } }]) : [],
    any ? Shop.find(byText(any)).select("name dealsLocation.area dealsLocation.address").lean() : [],
    ...others.filter((f) => !f.text).map((f) => Deal.distinct("shopId", f.deal)),
  ]);
  let ids = [...new Set([...deals, ...named].map(String))];
  for (const list of plain) {
    const have = new Set(list.map(String));
    ids = ids.filter((id) => have.has(id));
  }
  if (!any) return new Set(ids);
  const by = new Map(withWords.map((r) => [String(r._id), words.map((_, i) => r[`w${i}`])]));
  for (const s of namedWords) {
    const own = words.map((rx) => [s.name, s.dealsLocation?.area, s.dealsLocation?.address].some((v) => rx.test(v || "")));
    const had = by.get(String(s._id));
    by.set(String(s._id), had ? had.map((v, i) => v || own[i]) : own);
  }
  return new Set(ids.filter((id) => by.get(id)?.every(Boolean)));
}

const LOOK_THROUGH = 3000; // shops

/**
 * Very many shops match, and the customer is at `center`: go outward ring by ring. When that many shops around are not enough to fill the list,
 * few of them match after all: ask at once for every one there is. `within`: only inside a box this many degrees around (else the whole country).
 */
async function* outward(center, filters, within) {
  const given = new Set();
  for await (const ring of ringsOf(center, { ok: listable, corners: false, far: !within })) {
    for (let i = 0; i < ring.length && given.size < LOOK_THROUGH; i += 1000) {
      const some = ring.slice(i, i + 1000);
      const hit = await foundAmong(some.map((x) => x.id), filters);
      for (const x of some) given.add(x.id);
      yield some.filter((x) => hit.has(x.id));
    }
    if (given.size >= LOOK_THROUGH) break;
  }
  const rest = [...(await foundAnywhere(filters))].filter((id) => !given.has(id));
  if (rest.length) yield await shopsByDistance(rest, center, { ok: listable, within });
}

/** What puts shops roughly in order: { best: its biggest discount, n: products, ess: daily essentials among them, blank: without a type } per shop, from its live products. */
async function ranksOf(match) {
  const isIn = (list) => ({ $sum: { $cond: [{ $in: [{ $ifNull: ["$category", ""] }, list] }, 1, 0] } });
  const essentials = Object.keys(TIER_OF).filter((c) => TIER_OF[c] === 0);
  const rows = await Deal.aggregate([{ $match: { ...match, ...LIVE_DEALS() } }, { $group: { _id: "$shopId", best: { $max: "$percent" }, n: { $sum: 1 }, ess: isIn(essentials), blank: isIn([""]) } }]);
  return new Map(rows.map((r) => [String(r._id), r]));
}
let ranksKept = null; // { exp, all: a promise }: of every shop, for two minutes. Only the order comes from it, so a copy this old hides nothing.
const allRanks = () => {
  if (!ranksKept || ranksKept.exp < Date.now()) {
    const kept = { exp: Date.now() + 120_000, all: ranksOf({}) };
    kept.all.catch(() => ranksKept === kept && (ranksKept = null));
    ranksKept = kept;
  }
  return ranksKept.all;
};

/**
 * Very many shops match and there is no position to go by: the best `n`. Their exact order needs every product of every one of them, so they
 * are first put roughly in order (daily essentials, then the bigger discount), and more than enough are then compared properly.
 */
async function bestOf(ids, n, how) {
  const ranks = await allRanks();
  const rows = [...ids].map((id) => ({ id, best: 0, n: 0, ess: 0, blank: 0, ...ranks.get(id) }));
  const group = (r) => (!r.ess ? 2 : r.ess / r.n >= 0.5 ? 0 : 1);
  const order = (a, b) => (b.best || 0) - (a.best || 0) || (a.id < b.id ? -1 : 1);
  const main = await collect([[...rows].sort((a, b) => group(a) - group(b) || order(a, b))], n * 2, how);
  // A vegetable lari often leaves the type of its products blank: only their names tell (lib/vegCore.js), so those are looked at as well.
  const have = new Set(main.map((c) => String(c._id)));
  const blank = await collect([rows.filter((r) => r.blank && group(r) && !have.has(r.id)).sort(order)], n, how);
  return [...main, ...blank].sort(compareShops).slice(0, n);
}

/**
 * A search over EVERY shop: words (all must be found in the shop's name, area, address or product names) and/or one product type and/or a price.
 * The better match comes first, and among equals, with a square, the nearest (a type or price alone looks around it, words look everywhere), otherwise the best. Only the
 * square's centre is used, never an exact position. Fewer than `n` come back only when no more match.
 */
export async function getNearbySearch({ q = "", category = "", under = null, cell = null, n = SEARCH_SIZE }) {
  await connectDB();
  const center = cell ? cellCenter(cell) : null;
  const word = searchWord(q);
  const view = await viewNow();
  const cat = DEAL_CATEGORY_IDS.includes(category) ? foldCat(category, view.fold) : "";
  if (!word && !cat && under == null) return center ? getNearbyArea({ ...cell, n }) : getNearbyGlobal({ n });
  const seenOf = (c) => filterShops([c], { q, category: cat, under })[0]; // exactly what the customer's phone will show of this shop
  const keep = (c) => Boolean(seenOf(c));
  const cards = await findShops({ q, word, cat, under, view, center, n, keep });
  if (!word) return finish(cards);

  // The better match first (lib/searchRank.js), judged by what the customer will see of each shop.
  const levels = new Map();
  const level = (c) => {
    const id = String(c._id);
    if (!levels.has(id)) levels.set(id, cardLevels(q, seenOf(c)).shop);
    return levels.get(id);
  };
  const group = (c) => matchGroup(level(c), c.distanceKm);
  // A full list holds the nearest shops, and some of them match only loosely: those that have the very words in one name are then asked for on their own as well.
  if (cards.length >= n && cards.some((c) => group(c) > 0)) {
    const have = new Set(cards.map((c) => String(c._id)));
    for (const c of await findShops({ q, word: wholeWords(q), exact: true, cat, under, view, center, n, keep: (c) => keep(c) && level(c) === 0 })) if (!have.has(String(c._id))) cards.push(c);
  }
  const places = new Map(cards.map((c) => [c, center ? distanceKm(center, c) : 0]));
  cards.sort((a, b) => group(a) - group(b) || (center ? places.get(a) - places.get(b) : compareShops(a, b)));
  return finish(cards.slice(0, n));
}

/** The first `n` cards (nearest first, or the best without a position) that `keep` accepts, found in the database by `word` (a pattern), the other words, the type and the price. `exact`: `word` already holds all the words, and one name must have them. */
async function findShops({ q, word, exact = false, cat, under, view, center, n, keep }) {
  const how = { center, view, keep };

  // Ask the database for the shops whose own text, or a live product's name, has the longest word; every word is then checked on each card.
  const rx = word ? new RegExp(word, "i") : null;
  const typed = { ...(under != null ? { newPrice: { $lte: under } } : {}), ...(cat === "vegetables" ? { category: { $in: ["vegetables", "", null] } } : cat === "fashion" && view.fold ? { category: { $in: ["fashion", ...EXTRA_IDS] } } : cat ? { category: cat } : {}) }; // vegetables: also products with no type (the cards decide by name / vegetable shop)
  const several = !exact && queryWords(q).length > 1; // the words may be on different products: then the one with the longest word need not be of this type and price (the line below asks for that on its own)
  const main = { deal: { ...LIVE_DEALS(), ...(rx ? { name: rx } : {}), ...(rx && several ? {} : typed) }, text: exact && queryWords(q).length < 2 ? null : rx };
  const others = exact ? [] : [
    // A word that is in very many shops' address says nothing about their products: the type and the price are asked for on their own as well.
    ...(rx && Object.keys(typed).length ? [{ deal: { ...LIVE_DEALS(), ...typed }, text: null }] : []),
    ...otherWords(q).map((w) => ({ deal: { ...LIVE_DEALS(), name: new RegExp(w, "i") }, text: new RegExp(w, "i") })),
  ];
  const [found, ...more] = await Promise.all([main, ...others].map(probe));

  // One word (or type) that few shops have is enough to fetch them all, however common the others are.
  const few = [found, ...more].filter(Boolean).sort((a, b) => a.size - b.size)[0] || null;
  const ids = few && (found ? new Set([...found].filter((id) => few.has(id))) : await foundAmong([...few], [main]));
  if (ids && !ids.size) return [];

  if (center) {
    const within = word ? null : FARTHEST;
    const lists = ids ? [await shopsByDistance([...ids], center, { ok: listable, within })] : outward(center, [main, ...others], within);
    return nearestFirst(await collect(lists, n, how), center);
  }
  if (ids && ids.size <= 3000) return (await cardsOf([...ids].map((id) => ({ id })), how)).sort(compareShops).slice(0, n);
  return bestOf(ids || (await foundAnywhere([main, ...others])), n, how);
}

/** How many products customers can see now, by the type they see them under (for the admin's Behaviour page). */
export async function liveCategoryCounts() {
  if (countsKept && countsKept.exp > Date.now()) return countsKept.out;
  await connectDB();
  const view = await viewNow();
  const out = {};
  let products = 0;
  const count = async (shops) => {
    const deals = await Deal.find({ shopId: { $in: shops.map((s) => s._id) }, ...LIVE_DEALS() }).select("shopId name category endsAt createdAt").lean();
    products += deals.length;
    for (const c of buildCards(shops, deals, null, null, view)) for (const d of c.deals) if (d.category) out[d.category] = (out[d.category] || 0) + 1;
  };
  const shops = (await Shop.find({ dealsLimit: { $gt: 0 } }).select("name status trialEndsAt paidUntil dealsLimit dealsLocation dealsVegShop").lean()).filter(listable);
  let at = 0;
  await Promise.all([1, 2, 3, 4].map(async () => { while (at < shops.length) await count(shops.slice(at, (at += 1000))); })); // four at a time
  if (products > NEWEST) countsKept = { out, exp: Date.now() + 300_000 }; // going through this many takes a while: the same answer for five minutes
  return out;
}
let countsKept = null;

/** Every shop that may be listed now, as the database has it (for the notifications, which go through all of them). */
export async function listableShops() {
  await connectDB();
  return (await Shop.find({ dealsLimit: { $gt: 0 } }).select(SHOP_FIELDS).lean()).filter(listable);
}

/** The cards of these shops as customers get them, without a distance; a shop with nothing live has none. */
export const cardsForShops = async (shops) => buildCards(shops, await dealsOf(shops.map((s) => s._id)), null, null, await viewNow()).map(publicCard);

async function loadShopDeals(key) {
  await connectDB();
  const shop = await Shop.findOne({ slug: key }).select(SHOP_FIELDS).lean();
  if (!listable(shop)) return null;
  const deals = liveDealsOf(await Deal.find({ shopId: shop._id, endsAt: { $gte: new Date() }, hidden: { $ne: true } }).lean(), shop);
  return deals.length ? (await attachProof([shopCard(shop, deals, null, await viewNow())]))[0] : null;
}

/** The cards of these shops (by link name), the way the list has them (still with the private bits the cache needs). A shop that can't be listed, or has no live product, is left out. */
export async function loadShopCardsBySlug(slugs) {
  const list = [...new Set((slugs || []).filter((x) => typeof x === "string" && SLUG_RE.test(x)))].slice(0, 200);
  if (!list.length) return [];
  await connectDB();
  const shops = await Shop.find({ slug: { $in: list }, dealsLimit: { $gt: 0 } }).select(SHOP_FIELDS).lean();
  return attachProof(buildCards(shops, await dealsOf(shops.map((s) => s._id)), null, null, await viewNow()));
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

/** Count the taps of one person ([{ slug, kind }]): each once per day per shop per kind. `who` is the app's random id or, failing that, the network. Returns how many were for a shop in the app. */
export async function recordTaps(taps, who) {
  return who ? saveTaps(taps.map((t) => ({ ...t, who, at: Date.now() }))) : 0;
}

/** The same for many customers at once: [{ slug, kind, who, at }] (`at`: when it happened, in ms; it counts for that day). */
export async function saveTaps(taps) {
  const list = taps.filter((t) => DEAL_KINDS.includes(t.kind) && typeof t.slug === "string").map((t) => ({ ...t, slug: t.slug.toLowerCase() }));
  if (!list.length) return 0;
  await connectDB();
  const shops = await Shop.find({ slug: { $in: [...new Set(list.map((t) => t.slug))] }, dealsLimit: { $gt: 0 } }).select("slug").lean();
  const idOf = new Map(shops.map((s) => [s.slug, s._id]));
  const known = list.filter((t) => idOf.has(t.slug));
  await bulkUpsert(
    DealTap,
    known.map(({ slug, kind, who, at }) => {
      const day = istToday(new Date(at));
      return {
        updateOne: {
          filter: { _id: `${idOf.get(slug)}:${day}:${kind}:${idHash(who)}` },
          update: { $setOnInsert: { shopId: idOf.get(slug), day, kind, createdAt: new Date(at), purgeAt: new Date(at + 400 * 86400e3) } },
          upsert: true,
        },
      };
    })
  );
  return known.length;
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
