// The admin's Shops list worked out from one small row per shop: the counts, the monthly revenue, what needs attention, and which shops are on
// the page that is open. Pure (no database), so tests can use it. Only the shops on that page are then read in full (lib/adminHome.js).
import { phoneDigits } from "./phone.js";
import { isShopActive } from "./shop.js";

export const PAGE_SIZES = [5, 10, 15, 25];
const NAMES_SHOWN = 6; // names per line in the "Needs your attention" box

/** Which billing bucket a shop is in right now. */
export function category(s, live) {
  if (s.status === "paused") return "paused";
  if (!live) return "due";
  return s.status === "active" ? "paid" : "trial";
}

const abc = new Intl.Collator("en", { sensitivity: "base" });
const SORTERS = {
  new: null, // the rows come newest first
  name: () => (a, b) => abc.compare(a.name, b.name),
  price: () => (a, b) => b.totalPrice - a.totalPrice,
  activity: (activity) => (a, b) => (activity[b.id]?.ratings || 0) - (activity[a.id]?.ratings || 0),
};

/** What the address bar asks for, cleaned: { q, status, sort, pageSize, page }. */
export function readView(sp) {
  return {
    q: String(sp.q || "").trim().toLowerCase(),
    status: ["paid", "trial", "due", "paused", "closed"].includes(sp.status) ? sp.status : "all",
    sort: Object.hasOwn(SORTERS, String(sp.sort)) ? String(sp.sort) : "new",
    pageSize: PAGE_SIZES.includes(Number(sp.per)) ? Number(sp.per) : 10,
    page: Math.floor(Number(sp.page)) || 1,
  };
}

/** Does the typed text (small letters) fit the shop: its name, link name, owner or contact name; or 4 or more digits of a phone number. */
function finder(q, owners) {
  if (!q) return null;
  const digits = phoneDigits(q);
  const has = (v) => Boolean(v) && v.toLowerCase().includes(q);
  return (s) => {
    const o = owners.get(s.ownerId);
    return has(s.name) || has(s.slug) || has(o?.email) || has(o?.name) || has(s.contactName) || (digits.length >= 4 && (phoneDigits(s.phone).includes(digits) || phoneDigits(s.phone2).includes(digits)));
  };
}

/**
 * @param rows      every shop, newest first: { id, name, slug, ownerId, status, trialEndsAt, paidUntil (Date or null), totalPrice, contactName, phone, phone2, deleteBy, unpaidSince }
 *                  (`deleteBy`: stopped long ago, its data must be gone by then; `unpaidSince`: live, but its fixed monthly price is unpaid since long ago)
 * @param view      from readView
 * @param owners    Map: user id -> { name, email }; only needed for a search
 * @param activity  { shop id: { ratings } }; only needed for the "Most ratings" order
 * @param bursts    { shop id: number }, @param spikes { shop id: ... }: may still name shops that were deleted since, those are left out
 */
export function shopsView({ rows, view, owners = new Map(), activity = {}, bursts = {}, spikes = {}, now = new Date() }) {
  const counts = { all: rows.length, paid: 0, trial: 0, due: 0, paused: 0 };
  const lists = { due: { count: 0, first: [] }, spike: { count: 0, first: [] }, burst: { count: 0, first: [] }, delete: { count: 0, first: [], late: 0 }, unpaid: { count: 0, first: [] } };
  const note = (list, s) => {
    list.count += 1;
    if (list.first.length < NAMES_SHOWN) list.first.push({ id: s.id, name: s.name });
  };
  let revenue = 0; // each paying shop's own agreed price, with its add-ons
  const fits = finder(view.q, owners);
  const found = [];
  for (const s of rows) {
    const kind = category(s, isShopActive(s, now));
    counts[kind] += 1;
    if (kind === "paid") revenue += s.totalPrice;
    if (kind === "due") note(lists.due, s);
    if (spikes[s.id]) note(lists.spike, s);
    if (bursts[s.id] > 0 && kind !== "paused") note(lists.burst, s);
    if (s.deleteBy) note(lists.delete, s);
    if (s.deleteBy && new Date(s.deleteBy) < now) lists.delete.late += 1;
    if (s.unpaidSince) note(lists.unpaid, s);
    const inTab = view.status === "closed" ? Boolean(s.deleteBy || s.unpaidSince) : view.status === "all" || kind === view.status;
    if (inTab && (!fits || fits(s))) found.push(s);
  }
  const sorter = SORTERS[view.sort]?.(activity);
  if (sorter) found.sort(sorter); // (equal ones stay newest first)
  else if (view.status === "closed") found.sort((a, b) => (a.deleteBy || "9").localeCompare(b.deleteBy || "9") || (a.unpaidSince || "").localeCompare(b.unpaidSince || "")); // what must go first is first
  const pages = Math.max(1, Math.ceil(found.length / view.pageSize));
  const page = Math.min(Math.max(1, view.page), pages);
  return { counts, revenue, lists, total: found.length, page, pages, ids: found.slice((page - 1) * view.pageSize, page * view.pageSize).map((s) => s.id) };
}
