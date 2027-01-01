// Nearby Deals (customer app): the small rules the screens share. Pure, so tests can use it.
import { dayDiff } from "./dealsBillingCore.js";
import { istToday, matchesQuery, queryWords } from "./dealsCore.js";
import { hoursStatus } from "./dealsHours.js";
import { rankShops, tierOf } from "./nearbyRank.js";
import { cardLevels, matchGroup } from "./searchRank.js";
import { soldLast, soldToday } from "./todayCore.js";

/** How long a deal has left, as words and a colour: { label, tone: "red" | "amber" | "calm", days }. */
export function endsIn(endsAt, now = new Date()) {
  const n = dayDiff(istToday(now), istToday(new Date(endsAt)));
  if (n <= 0) return { label: "Ends today", tone: "red", days: 0 };
  if (n === 1) return { label: "Ends tomorrow", tone: "amber", days: 1 };
  return { label: `${n} days left`, tone: n <= 3 ? "amber" : "calm", days: n };
}

/** Added today or yesterday (India time). */
export const isNew = (addedAt, now = new Date()) => {
  if (!addedAt) return false;
  const d = dayDiff(istToday(new Date(addedAt)), istToday(now));
  return d >= 0 && d <= 1;
};

/** Rupees saved, or null. */
export const savings = (d) => (d?.oldPrice != null && d?.newPrice != null && d.oldPrice > d.newPrice ? Math.round((d.oldPrice - d.newPrice) * 100) / 100 : null);

/** What the product sheet (and its walk preview) needs to know about a shop. */
export const sheetShop = (s, distanceKm = s.distanceKm) => ({
  slug: s.slug, name: s.name, area: s.area, address: s.address || "", phone: s.phone || null, logoUrl: s.logoUrl || null, photoUrl: s.photoUrl || null, lat: s.lat ?? null, lng: s.lng ?? null, distanceKm: distanceKm ?? null,
  ...(s.hours ? { hours: s.hours } : {}), ...(s.hereAt ? { hereAt: s.hereAt } : {}), ...(s.going > 0 ? { going: s.going } : {}), ...(s.landmark ? { landmark: s.landmark } : {}), ...(s.entranceUrl ? { entranceUrl: s.entranceUrl } : {}),
});

/** Every product of every shop in one list, each with a little about its shop. */
export const flattenDeals = (shops) =>
  (shops || []).flatMap((s) =>
    s.deals.map((d) => ({
      ...d,
      shop: sheetShop(s),
    }))
  );

/**
 * Narrow the shops: `q` (every word found in the shop's name or area, or in a product's name), `category`, and
 * `under` (new price at most this many rupees). Words that match the shop keep all its products; words that
 * match only a product keep just that product. When no single product has all the words but the shop's products have them
 * together ("tomato onion"), each product with one of them stays, as the server finds such a shop too. A shop stays only if some product is left, and its list and
 * best discount are worked out again from what is left.
 */
export function filterShops(shops, { q = "", category = "", under = null } = {}) {
  const out = [];
  for (const s of shops || []) {
    const shopHit = matchesQuery(q, s.name, s.area, s.address);
    const narrowed = Boolean(q.trim() || category || under != null);
    const own = [s.name, s.area, s.address];
    let hit = (d) => shopHit || matchesQuery(q, ...own, d.name);
    if (!shopHit && !s.deals.some(hit) && matchesQuery(q, ...own, s.deals.map((d) => d.name))) {
      const words = queryWords(q).filter((w) => !matchesQuery(w, ...own));
      hit = (d) => words.some((w) => matchesQuery(w, d.name));
    }
    const deals = s.deals.filter(
      (d) =>
        hit(d) &&
        (!category || d.category === category) &&
        (under == null || (d.newPrice != null && d.newPrice <= under))
    );
    if (!deals.length) continue;
    const card = { ...s, deals, bestPercent: deals.reduce((m, d) => Math.max(m, d.percent || 0), 0) || null };
    if (narrowed) {
      // only what matched is counted (a list that carries some of a shop's products also carries the full count, see lib/feedCore.js)
      if (card.total > s.deals.length) card.cut = true; // some of this shop's products were not looked at
      delete card.total;
      delete card.more;
    }
    out.push(card);
  }
  return out;
}

/** The "Within 10 km" option (off unless the customer turns it on). */
export const WITHIN_KM = 10;

/** Only the shops at most `km` away (each shop already carries its distanceKm). A shop whose distance is unknown is left out. */
export const withinKm = (shops, km = WITHIN_KM) => (shops || []).filter((s) => Number.isFinite(s.distanceKm) && s.distanceKm <= km);

/**
 * Which of the shops the home list shows. Only two things may leave a shop out: the "5 minute walk" limit (on by itself when at
 * least MIN_NEAR shops are that close, never while searching or filtering) and "Within 10 km" (only when the customer turned it
 * on). `fartherHidden`: the walk limit is hiding some right now, so the screen must say so and offer them. Nothing else, a paid
 * place at the top included, takes a shop out of the list.
 */
export function listedShops(shops, { loc = null, walk = true, within = false, filtering = false } = {}) {
  const walkShops = loc ? withinKm(shops, WALK_KM) : [];
  const walkApplied = walk && Boolean(loc) && walkShops.length >= MIN_NEAR && !filtering;
  const wide = within && loc ? withinKm(shops, WITHIN_KM) : shops || [];
  return { walkShops, walkApplied, list: walkApplied ? walkShops : wide, fartherHidden: walkApplied && wide.length > walkShops.length };
}

/** Has this shop told its opening hours (so the app can know whether it is open)? */
export const tellsHours = (s, now = new Date()) => hoursStatus(s?.hours, now) !== null;
/** Closed at this moment. A shop that gave no hours is never called closed. */
export const closedNow = (s, now = new Date()) => hoursStatus(s?.hours, now)?.open === false;

/**
 * "Open now" left these shops out (`closed`): how many of them the list would otherwise show, so the screen can say so. It looks exactly as far
 * as the list does (`fartherHidden`: the 5-minute walk is hiding others, and a button under the list offers those) and through the same words and filters.
 */
export function hiddenClosed(closed, { loc = null, within = false, fartherHidden = false, q = "", category = "", under = null } = {}) {
  const scope = fartherHidden ? withinKm(closed, WALK_KM) : within && loc ? withinKm(closed, WITHIN_KM) : closed || [];
  return filterShops(scope, { q, category, under }).length;
}

export const SORTS = {
  rec: { label: "Recommended" },
  near: { label: "Nearest", needsLocation: true },
  top: { label: "Top discount" },
  ending: { label: "Ending soon" },
  newest: { label: "Newly added" },
};

/** Shops found by words: the better match first, among equals the nearest, and in each shop its better products first (lib/searchRank.js). */
function matchShops(shops, q) {
  return rankShops(shops)
    .map((s) => {
      const { shop, deals } = cardLevels(q, s);
      const level = new Map(s.deals.map((d, i) => [d, deals[i]]));
      const mixed = deals.some((l) => l !== deals[0]);
      return { s: mixed ? { ...s, deals: [...s.deals].sort((a, b) => level.get(a) - level.get(b)) } : s, g: matchGroup(shop, s.distanceKm) };
    })
    .sort((a, b) => a.g - b.g || (a.s.distanceKm ?? 0) - (b.s.distanceKm ?? 0))
    .map((x) => x.s);
}

/** Order the shops. Ties fall back to the name, so the order never jumps about. `q`: the words searched for; the usual order ("rec") is then the better match first. */
export function sortShops(shops, sort, q = "") {
  const endOf = (s) => Math.min(...s.deals.map((d) => new Date(d.endsAt).getTime()));
  const addedOf = (s) => Math.max(...s.deals.map((d) => (d.addedAt ? new Date(d.addedAt).getTime() : 0)));
  if (sort === "rec" && q.trim()) return matchShops(shops, q);
  if (sort === "rec") return rankShops(shops); // daily essentials first (see nearbyRank.js)
  const by = {
    near: (a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9),
    top: (a, b) => (b.bestPercent || 0) - (a.bestPercent || 0),
    ending: (a, b) => endOf(a) - endOf(b),
    newest: (a, b) => addedOf(b) - addedOf(a),
  }[sort];
  return [...(shops || [])].sort((a, b) => (by ? by(a, b) : 0) || (b.bestPercent || 0) - (a.bestPercent || 0) || a.name.localeCompare(b.name));
}

/** The categories that have at least one live product, with how many: [{ id, n }], biggest first. */
export function categoryCounts(shops) {
  const n = new Map();
  for (const s of shops || []) {
    for (const d of s.deals) if (d.category) n.set(d.category, (n.get(d.category) || 0) + 1);
    for (const [c, k] of Object.entries(s.more?.cats || {})) n.set(c, (n.get(c) || 0) + k); // products the list doesn't carry
  }
  // Daily essentials first, then by how many products.
  return [...n.entries()].map(([id, c]) => ({ id, n: c })).sort((a, b) => tierOf(a.id) - tierOf(b.id) || b.n - a.n || a.id.localeCompare(b.id));
}

/** The strips on the home screen: soonest to end, biggest discount, newest. Each at most `max` products. */
export function pickStrips(shops, now = new Date(), max = 10) {
  const all = flattenDeals(shops);
  const take = (list) => soldLast(list, now).slice(0, max); // a strip is a suggestion: what can be bought today comes first
  return {
    ending: take([...all].sort((a, b) => new Date(a.endsAt) - new Date(b.endsAt) || (b.percent || 0) - (a.percent || 0)).filter((d) => endsIn(d.endsAt, now).days <= 3)),
    top: take([...all].filter((d) => d.percent != null).sort((a, b) => b.percent - a.percent || new Date(a.endsAt) - new Date(b.endsAt))),
    fresh: take([...all].filter((d) => isNew(d.addedAt, now)).sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt))),
    essentials: take([...all].filter((d) => tierOf(d.category) === 0).sort((a, b) => (b.percent || 0) - (a.percent || 0) || new Date(a.endsAt) - new Date(b.endsAt))),
    // Only the products in this list: tapping the tile must be able to show as many as it says.
    endingToday: all.filter((d) => endsIn(d.endsAt, now).days === 0).length,
    newToday: all.filter((d) => isNew(d.addedAt, now)).length,
    bestPercent: all.reduce((m, d) => Math.max(m, d.percent || 0), 0),
  };
}

const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;

/** The message that goes out when a customer shares a product. */
export function shareText(d, shop, url) {
  const price = d.newPrice != null ? ` for ${inr(d.newPrice)}${d.oldPrice != null ? ` (was ${inr(d.oldPrice)})` : ""}` : "";
  const off = d.percent != null ? `${d.percent}% off ` : "";
  return `🏷️ ${off}${d.name}${price} at ${shop.name}${shop.area ? `, ${shop.area}` : ""}. See it: ${url}`;
}

/** Saved products live on the customer's phone: a list of ids, newest first, never more than `max`. */
export function toggleId(ids, id, max = 200) {
  const list = Array.isArray(ids) ? ids.filter((x) => typeof x === "string") : [];
  return list.includes(id) ? list.filter((x) => x !== id) : [id, ...list].slice(0, max);
}

/** "Within 5 minutes": a walk of about 5 minutes (80 m a minute). */
export const WALK_M_PER_MIN = 80;
export const WALK_MIN = 5;
export const WALK_KM = (WALK_MIN * WALK_M_PER_MIN) / 1000;
/** The 5-minute filter only applies when at least this many shops are that close, so nobody is left with an empty screen. */
export const MIN_NEAR = 3;
/** Minutes on foot for a distance in km (at least 1). */
export const walkMinutes = (km) => Math.max(1, Math.round((km * 1000) / WALK_M_PER_MIN));
/** Walking time is only worth saying for a short way. */
export const WALK_SHOW_KM = 1.5;

/**
 * "Today's pick near you": one shop and one product to go for, so a customer who scrolls without deciding gets a single clear choice.
 * Needs the shops with their distance. Skips shops that are closed now. Among shops within 1.5 km it takes a product that ends today
 * (or tomorrow) at the nearest of them (never one that is sold out today); if none, the nearest shop's biggest discount. Returns { shop, deal, reason: "ending" | "near" } or null.
 */
const PICK_MAX_KM = 30;
export function todaysPick(shops, now = new Date()) {
  const canBuy = (s) => (s.deals?.some((d) => soldToday(d, now)) ? { ...s, deals: s.deals.filter((d) => !soldToday(d, now)) } : s);
  const open = (shops || []).map(canBuy).filter((s) => Number.isFinite(s.distanceKm) && s.deals?.length && hoursStatus(s.hours, now)?.open !== false);
  if (!open.length) return null;
  const byDistance = [...open].sort((a, b) => a.distanceKm - b.distanceKm || a.name.localeCompare(b.name));
  if (byDistance[0].distanceKm > PICK_MAX_KM) return null; // "near you" must be true: a customer in another city gets no pick
  const near = byDistance.filter((s) => s.distanceKm <= 1.5);
  const bucket = (d) => endsIn(d.endsAt, now).days;
  const ending = [];
  for (const s of near) {
    const soon = s.deals.filter((d) => bucket(d) <= 1).sort((a, b) => bucket(a) - bucket(b) || (b.percent || 0) - (a.percent || 0));
    if (soon.length) ending.push({ shop: s, deal: soon[0] });
  }
  if (ending.length) {
    ending.sort((a, b) => bucket(a.deal) - bucket(b.deal) || a.shop.distanceKm - b.shop.distanceKm);
    return { ...ending[0], reason: "ending" };
  }
  const s = byDistance[0];
  const deal = [...s.deals].sort((a, b) => (b.percent || 0) - (a.percent || 0) || new Date(a.endsAt) - new Date(b.endsAt))[0];
  return { shop: s, deal, reason: "near" };
}
