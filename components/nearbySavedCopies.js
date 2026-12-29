// A copy of each saved product, kept on the phone beside its id: the list a phone has may carry only some of a shop's products
// (lib/feedCore.js), and a customer's saved products are never sent to us to be looked up.
import { cleanDeal, cleanShop } from "@/lib/recentCore";

const KEY = "nb_saved_cards";
const MAX = 200;
const DAY_MS = 86_400_000;
const UNSEEN_DAYS = 14; // not met again in a list for this long: it may have been removed, so it is no longer shown from the copy
let mem = {}; // when the phone blocks storage, kept for this visit only

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    return v && typeof v === "object" && !Array.isArray(v) ? v : mem;
  } catch {
    return mem;
  }
}

function write(v) {
  mem = v;
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {}
}

export function keepCopy(deal, shop) {
  const d = cleanDeal(deal);
  const s = cleanShop(shop);
  if (!d || !s) return;
  const all = read();
  const old = all[d.id];
  if (old && Date.now() - old.at < DAY_MS && JSON.stringify([old.d, old.s]) === JSON.stringify([d, s])) return;
  const next = { d, s, at: Date.now() };
  write(Object.fromEntries(Object.entries({ ...all, [d.id]: next }).slice(-MAX)));
}

export function dropCopy(id) {
  const all = { ...read() };
  if (!(id in all)) return;
  delete all[id];
  write(all);
}

/** The shop's own page has all its live products: a copy of one that is not there has been removed or has ended. */
export function pruneCopies(slug, liveIds) {
  const live = new Set(liveIds);
  const entries = Object.entries(read());
  const kept = entries.filter(([id, c]) => c?.s?.slug !== slug || live.has(id));
  if (kept.length !== entries.length) write(Object.fromEntries(kept));
}

/** The saved product as it was last seen, with its shop, or null when it has ended. */
export function copyOf(id, now = Date.now()) {
  const c = read()[id];
  if (!c?.d || !c.s || new Date(c.d.endsAt).getTime() < now || !(now - c.at < UNSEEN_DAYS * DAY_MS)) return null;
  return { ...c.d, shop: c.s, at: c.at };
}
