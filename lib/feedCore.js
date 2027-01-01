// The products feed of the customer app: what a phone has learnt about its customer, the order products are shown in,
// and which products of a big shop travel with the list. Plain functions (no React, no storage, no network), so tests can use them.
//
// How the order is made: every shop takes turns, so a shop with 50 products gets no more turns than a shop with 10.
// How soon a shop's next turn comes depends on how near it is, whether it is open, and what this customer has shown
// interest in. Within a shop its best product comes first. Every 6th card ignores the customer's taste, so the feed never
// closes in on itself. Nothing here can be bought: no paid or popularity field is read.
import { hoursStatus } from "./dealsHours.js";
import { tierOf } from "./nearbyRank.js";
import { sheetShop } from "./nearbyUi.js";
import { cardLevels, matchGroup } from "./searchRank.js";
import { soldToday } from "./todayCore.js";

export const PER_SHOP = 10; // products of one shop in the feed (all of them are on the shop's page)
export const FEED_PAGE = 20; // cards drawn at first, and added each time the customer nears the end

const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 3_600_000;
/** The India calendar day as a number (days since 1970). */
export const istDayNum = (t = Date.now()) => Math.floor((new Date(t).getTime() + IST_MS) / DAY_MS);

// ---------------------------------------------------------------------------------------------------------------------
// What the phone remembers. It never leaves the phone.

export const TASTE_MAX = 40; // no interest grows past this
export const SHOPS_MAX = 40;
export const SEEN_MAX = 300;
export const DONE_MAX = 100;
export const TASTE_CHARS = 16_000;
const DAY_CAP = 10; // one kind, or one shop, gains at most this much in a day
const HALF_LIFE_DAYS = 14;
const STALE_DAYS = 60; // not used for this long: start again
const SEEN_DAYS = 30;

/** action -> [points for the product's kind, points for the shop, prefix of its once-a-day key] */
const ACTIONS = {
  open: [1, 1, "o"], // the product stayed open for 2 seconds
  page: [0, 1, "p"], // the shop's page was opened
  cat: [2, 0, "t"], // a category tile was tapped
  save: [4, 2, "v"],
  share: [3, 2, "h"],
  go: [0, 6, "g"], // directions or call
  goProduct: [3, 0, "gc"], // directions for one product
};

export const emptyTaste = (day = 0, seed = 0) => ({ v: 1, day, seed, c: {}, s: {}, seen: {}, done: { day, k: [], g: {} } });

const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : 0); // a shop may be called "constructor"
const isObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** The stored text as a usable profile, faded by the days that have passed. Anything broken gives an empty one. Never throws. */
export function loadTaste(raw, day = istDayNum()) {
  try {
    const p = typeof raw === "string" ? JSON.parse(raw) : null;
    if (!p || p.v !== 1 || !isObj(p.c) || !isObj(p.s) || !isObj(p.seen) || !Number.isFinite(p.day)) return emptyTaste(day);
    const passed = Math.max(0, day - p.day);
    const out = emptyTaste(day, Number.isFinite(p.seed) ? p.seed >>> 0 : 0);
    if (passed > STALE_DAYS) return out;
    const fade = 0.5 ** (passed / HALF_LIFE_DAYS);
    for (const key of ["c", "s"]) {
      for (const [k, v] of Object.entries(p[key])) {
        const n = Math.round(Math.min(TASTE_MAX, v) * fade * 100) / 100;
        if (Number.isFinite(n) && n >= 0.25) out[key][k] = n;
      }
    }
    for (const [k, v] of Object.entries(p.seen)) if (Array.isArray(v) && day - v[1] <= SEEN_DAYS) out.seen[k] = [v[0], v[1], v[2] ? 1 : 0];
    if (p.done?.day === day && Array.isArray(p.done.k) && isObj(p.done.g)) out.done = { day, k: p.done.k.slice(-DONE_MAX), g: { ...p.done.g } };
    return out;
  } catch {
    return emptyTaste(day);
  }
}

/** The profile as it goes into the phone's storage: trimmed so it can never grow large. */
export function packTaste(p) {
  const seen = Object.entries(p.seen).sort((a, b) => b[1][1] - a[1][1]).slice(0, SEEN_MAX);
  const shops = Object.entries(p.s).sort((a, b) => b[1] - a[1]).slice(0, SHOPS_MAX);
  const done = { ...p.done, k: p.done.k.slice(-DONE_MAX) };
  let text = JSON.stringify({ ...p, s: Object.fromEntries(shops), seen: Object.fromEntries(seen), done });
  while (text.length > TASTE_CHARS && (seen.length || shops.length)) {
    if (seen.length) seen.splice(Math.floor(seen.length * 0.8));
    else shops.splice(Math.floor(shops.length * 0.8));
    text = JSON.stringify({ ...p, s: Object.fromEntries(shops), seen: Object.fromEntries(seen), done });
  }
  return text;
}

const seenKey = (id) => String(id).slice(-10);

const nextDay = (p, day) => ({ ...p, day, done: p.done.day === day ? p.done : { day, k: [], g: {} } });

/**
 * One thing the customer did. `about`: { id (product), slug (shop), cat (category) }. The same thing counts once a day.
 * Health products teach nothing (medicine is nobody's business). Returns the new profile (the same one if nothing changed).
 */
export function learn(p, action, about = {}, day = istDayNum()) {
  const { id, slug, cat } = about;
  if (cat === "health") return p;
  if (action === "unsave") {
    const key = `v:${id}`;
    const next = nextDay(p, day);
    const c = { ...next.c };
    const s = { ...next.s };
    if (cat && own(c, cat)) c[cat] = Math.max(0, c[cat] - 4);
    if (slug && own(s, slug)) s[slug] = Math.max(0, s[slug] - 2);
    return { ...next, c, s, done: { ...next.done, k: next.done.k.filter((x) => x !== key) } };
  }
  const rule = ACTIONS[action];
  if (!rule) return p;
  const [dc, ds, prefix] = rule;
  const what = action === "cat" ? cat : action === "page" || action === "go" || action === "goProduct" ? slug : id;
  if (!what) return p;
  const next = nextDay(p, day);
  const key = `${prefix}:${what}`;
  if (next.done.k.includes(key)) return p;
  const g = { ...next.done.g };
  const add = (map, name, points, tag) => {
    if (!name || !points) return map;
    const room = DAY_CAP - own(g, tag);
    if (room <= 0) return map;
    const give = Math.min(points, room);
    g[tag] = own(g, tag) + give;
    return { ...map, [name]: Math.min(TASTE_MAX, own(map, name) + give) };
  };
  const c = add(next.c, cat, dc, `c:${cat}`);
  const s = add(next.s, slug, ds, `s:${slug}`);
  let seen = next.seen;
  if ((action === "open" || action === "save") && id) {
    const old = seen[seenKey(id)];
    seen = { ...seen, [seenKey(id)]: [old?.[0] || 1, day, 1] };
  }
  return { ...next, c, s, seen, done: { day, k: [...next.done.k, key].slice(-DONE_MAX), g } };
}

/** A card was on screen: counted once a day. A product seen on several days and never opened stops leading its shop. */
export function markSeen(p, id, day = istDayNum()) {
  const k = seenKey(id);
  const old = Object.hasOwn(p.seen, k) ? p.seen[k] : null;
  if (old && old[1] === day) return p;
  return { ...p, seen: { ...p.seen, [k]: [Math.min(9, (old?.[0] || 0) + 1), day, old?.[2] || 0] } };
}

// ---------------------------------------------------------------------------------------------------------------------
// The order.

function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
// A last mix: names that differ by one letter would otherwise get nearly the same number.
function mix(h) {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

const NEED = [1, 0.7, 0.5, 0.3]; // by tierOf: daily essentials first
const endTime = (d) => new Date(d.endsAt).getTime();
const addedTime = (d) => (d.addedAt ? new Date(d.addedAt).getTime() : 0);

function interest(cat, p) {
  const need = cat ? NEED[tierOf(cat)] : 0.5; // laris often leave the kind blank
  const points = cat && cat !== "health" ? own(p.c, cat) : 0;
  return 0.5 * need + 0.5 * (points / (points + 8));
}

function quality(d, p, today) {
  const disc = d.percent == null ? 0.3 : Math.min(d.percent, 50) / 50; // capped: a made-up 90% buys nothing extra
  const fresh = d.addedAt ? Math.max(0, 1 - Math.max(0, today - istDayNum(d.addedAt)) / 7) : 0;
  const left = istDayNum(d.endsAt) - today;
  const ending = left <= 0 ? 1 : left === 1 ? 0.6 : 0;
  const seen = Object.hasOwn(p.seen, seenKey(d.id)) ? p.seen[seenKey(d.id)] : null;
  const before = seen ? seen[0] - (seen[1] === today ? 1 : 0) : 0;
  const tired = seen && seen[2] ? 0 : Math.min(0.3, 0.1 * before);
  return Math.max(0, Math.min(1, 0.35 * interest(d.category, p) + 0.25 * disc + 0.2 * fresh + 0.1 * ending + 0.1 * (d.imageUrl ? 1 : 0) - tired));
}

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Every product with the key it is ordered by (smaller comes first). */
function keyed(shops, p, { today, now, cap }) {
  const out = [];
  for (const s of shops) {
    const items = s.deals.map((d) => ({ d, q: quality(d, p, today) })).sort((a, b) => b.q - a.q || byText(a.d.id, b.d.id)).slice(0, cap);
    const date = new Date(now);
    if (items.some((x) => soldToday(x.d, date))) items.sort((a, b) => soldToday(a.d, date) - soldToday(b.d, date)); // the same products, those sold out today after the others
    if (!items.length) continue;
    const km = s.distanceKm;
    const near = km == null ? 0.5 : 1 / (1 + (km / 0.8) ** 1.5);
    const liked = own(p.s, s.slug);
    const best = items.reduce((m, x) => Math.max(m, interest(x.d.category, p)), 0);
    const open = hoursStatus(s.hours, new Date(now))?.open === false ? 0.5 : 1;
    const weight = (0.3 + 0.35 * near + 0.25 * (liked / (liked + 6)) + 0.25 * best) * open;
    const turn = mix(fnv1a(`${p.seed}|${today}|${s.slug}`)) / 2 ** 32; // equal shops swap places from day to day
    const info = sheetShop(s);
    items.forEach((x, r) => out.push({ d: x.d, shop: info, key: (r + 1 - 0.5 * x.q - 0.3 * turn) / weight }));
  }
  return out.sort((a, b) => a.key - b.key || byText(a.shop.slug, b.shop.slug) || byText(a.d.id, b.d.id));
}

const SORT_BY = {
  near: (a, b) => (a.shop.distanceKm ?? 1e9) - (b.shop.distanceKm ?? 1e9) || (b.d.percent || 0) - (a.d.percent || 0),
  top: (a, b) => (b.d.percent || 0) - (a.d.percent || 0) || endTime(a.d) - endTime(b.d),
  ending: (a, b) => endTime(a.d) - endTime(b.d) || (b.d.percent || 0) - (a.d.percent || 0),
  newest: (a, b) => addedTime(b.d) - addedTime(a.d),
};

/** The order the customer asked for (nearest, top discount...): no taste, but still at most `cap` products of one shop. */
function sorted(shops, sort, cap) {
  const all = [];
  for (const s of shops) {
    const info = sheetShop(s);
    for (const d of s.deals) all.push({ d, shop: info });
  }
  all.sort((a, b) => SORT_BY[sort](a, b) || byText(a.shop.slug, b.shop.slug) || byText(a.d.id, b.d.id));
  const n = new Map();
  return all.filter((x) => {
    const c = n.get(x.shop.slug) || 0;
    n.set(x.shop.slug, c + 1);
    return c < cap;
  });
}

/** Found by words: the better match first, among equals the nearest shop. `g`: products that match equally well. (`shops` come in this order already, see sortShops.) */
function matched(shops, q) {
  const all = [];
  for (const s of shops) {
    const info = sheetShop(s);
    const { deals } = cardLevels(q, s);
    s.deals.forEach((d, i) => all.push({ d, shop: info, g: matchGroup(deals[i], s.distanceKm) }));
  }
  return all.sort((a, b) => a.g - b.g || (a.shop.distanceKm ?? 0) - (b.shop.distanceKm ?? 0));
}

const LOOK = 60; // how far ahead a card may be fetched from to keep a shop apart from itself

/**
 * The feed: the products of these shops, each with its shop, in the order to show them.
 * `prefix` (cards already on screen) stays exactly as it is and everything else follows it.
 * `match`: the words searched for; in the usual order the better match then comes first, whatever the customer's taste.
 * `cap`: at most this many of one shop. `mixCategories`: no more than 4 of 6 cards of one kind.
 */
export function rankFeed(shops, profile, { now = Date.now(), sort = "rec", cap = PER_SHOP, mixCategories = true, prefix = [], match = "" } = {}) {
  const today = istDayNum(now);
  const list = (shops || []).filter((s) => s.deals?.length);
  const personal = Object.keys(profile.c).length || Object.keys(profile.s).length || Object.keys(profile.seen).length;
  const ordered = sort !== "rec" && SORT_BY[sort];
  const byMatch = !ordered && Boolean(match.trim());
  const a = byMatch ? matched(list, match) : ordered ? sorted(list, sort, cap) : keyed(list, profile, { today, now, cap });
  const b = byMatch || ordered || !personal ? a : keyed(list, emptyTaste(today, profile.seed), { today, now, cap });

  const out = [...prefix];
  const used = new Set(prefix.map((d) => d.id));
  const perShop = new Map();
  for (const d of prefix) perShop.set(d.shop.slug, (perShop.get(d.shop.slug) || 0) + 1);
  const kinds = new Set();
  for (const x of a) if (x.d.category) kinds.add(x.d.category);
  const varied = mixCategories && !ordered && kinds.size > 1;

  const apart = (x, n) => {
    for (let i = out.length - 1, k = 0; k < n && i >= 0; i--, k++) if (out[i].shop.slug === x.shop.slug) return false;
    return true;
  };
  const balanced = (x) => {
    const c = x.d.category;
    if (!varied || !c) return true;
    let same = 0;
    for (let i = out.length - 1, k = 0; k < 5 && i >= 0; i--, k++) if (out[i].category === c) same++;
    return same < 4;
  };
  const free = (x) => !used.has(x.d.id) && (perShop.get(x.shop.slug) || 0) < cap;
  const start = [0, 0];
  for (;;) {
    const which = out.length % 6 === 5 ? 1 : 0; // every 6th card ignores taste
    const L = which ? b : a;
    while (start[which] < L.length && !free(L[start[which]])) start[which]++;
    const window = [];
    for (let i = start[which]; i < L.length && window.length < LOOK; i++) {
      if (!free(L[i])) continue;
      if (byMatch && window.length && L[i].g !== window[0].g) break; // keeping a shop apart from itself never puts a weaker match first
      window.push(L[i]);
    }
    if (!window.length) break;
    const pick = window.find((x) => apart(x, 3) && balanced(x)) || window.find((x) => apart(x, 3)) || window.find((x) => apart(x, 2)) || window.find((x) => apart(x, 1)) || window[0];
    out.push({ ...pick.d, shop: pick.shop });
    used.add(pick.d.id);
    perShop.set(pick.shop.slug, (perShop.get(pick.shop.slug) || 0) + 1);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// What travels with the list. The same for every customer, so the page can be shared.

/**
 * Ten of a shop's products: the 3 newest, the biggest discount, the one ending soonest, one each of up to 3 other kinds,
 * and the rest by turns (every product comes round within a few weeks). Returned in the order they came in.
 */
export function pickForFeed(deals, day = istDayNum(), n = PER_SHOP) {
  if (deals.length <= n) return deals;
  const chosen = new Set();
  const take = (d) => d && chosen.size < n && chosen.add(d);
  const rest = () => deals.filter((d) => !chosen.has(d));
  const newest = (a, b) => addedTime(b) - addedTime(a) || byText(a.id, b.id);
  [...deals].sort(newest).slice(0, 3).forEach(take);
  take(rest().sort((a, b) => (b.percent || 0) - (a.percent || 0) || byText(a.id, b.id))[0]);
  take(rest().sort((a, b) => endTime(a) - endTime(b) || (b.percent || 0) - (a.percent || 0) || byText(a.id, b.id))[0]);
  const have = new Set([...chosen].map((d) => d.category));
  const counts = new Map();
  for (const d of rest()) if (d.category && !have.has(d.category)) counts.set(d.category, (counts.get(d.category) || 0) + 1);
  [...counts.keys()]
    .sort((a, b) => tierOf(a) - tierOf(b) || counts.get(b) - counts.get(a) || byText(a, b))
    .slice(0, 3)
    .forEach((c) => take(rest().filter((d) => d.category === c).sort(newest)[0]));
  const left = rest().sort((a, b) => byText(a.id, b.id));
  const k = n - chosen.size;
  const from = (day * k) % left.length;
  for (let i = 0; i < k; i++) take(left[(from + i) % left.length]);
  return deals.filter((d) => chosen.has(d));
}

/**
 * The list as it is sent while the feed is on: a shop with more than ten products carries ten, plus `total` (how many it
 * has) and `more` (what the others would have added to the counts on screen).
 */
export function trimCards(cards, now = Date.now()) {
  const today = istDayNum(now);
  return (cards || []).map((s) => {
    if (s.deals.length <= PER_SHOP) return s;
    const deals = pickForFeed(s.deals, today);
    const sent = new Set(deals);
    const more = { cats: {}, ending: 0, fresh: 0 };
    for (const d of s.deals) {
      if (sent.has(d)) continue;
      if (d.category) more.cats[d.category] = (more.cats[d.category] || 0) + 1;
      if (istDayNum(d.endsAt) <= today) more.ending++;
      if (d.addedAt && today - istDayNum(d.addedAt) <= 1) more.fresh++;
    }
    return { ...s, deals, total: s.deals.length, more };
  });
}
