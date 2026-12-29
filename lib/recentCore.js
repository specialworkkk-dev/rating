// "You were heading to": the shops (and the product) a customer set off to, kept on their own phone so they can find the product again at the shop.
// Pure, so tests and the browser can use it.

export const RECENT_MAX = 3; // shops remembered
export const RECENT_HOURS = 24; // and for how long

const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v) => (Number.isFinite(v) ? v : null);

/** Only what is needed to show the product again (a small copy; the app prefers the fresh one from the list when it has it). */
export function cleanDeal(d) {
  if (!d || typeof d.id !== "string" || typeof d.name !== "string" || !d.endsAt) return null;
  return {
    id: text(d.id, 40), name: text(d.name, 80), imageUrl: text(d.imageUrl, 400) || null, oldPrice: num(d.oldPrice), newPrice: num(d.newPrice), percent: num(d.percent),
    category: text(d.category, 30) || null, endsAt: text(d.endsAt, 40), addedAt: text(d.addedAt, 40) || null,
  };
}

export function cleanShop(s) {
  if (!s || typeof s.slug !== "string" || typeof s.name !== "string" || !s.slug) return null;
  return {
    slug: text(s.slug, 60), name: text(s.name, 80), area: text(s.area, 60), address: text(s.address, 160), phone: text(s.phone, 20) || null,
    logoUrl: text(s.logoUrl, 400) || null, photoUrl: text(s.photoUrl, 400) || null, lat: num(s.lat), lng: num(s.lng),
  };
}

/** The new list after setting off to `shop` (with `deal`, or without). Newest first, one entry per shop, at most RECENT_MAX. */
export function addRecent(list, shop, deal = null, now = Date.now()) {
  const s = cleanShop(shop);
  if (!s) return Array.isArray(list) ? list : [];
  const old = (Array.isArray(list) ? list : []).find((e) => e?.shop?.slug === s.slug);
  const d = cleanDeal(deal) || old?.deal || null; // heading to the shop again without a product keeps the product from before
  const rest = (Array.isArray(list) ? list : []).filter((e) => e?.shop?.slug && e.shop.slug !== s.slug);
  return [{ shop: s, deal: d, at: now }, ...rest].slice(0, RECENT_MAX);
}

/** Drop the old ones, and a product that has ended (the shop stays). */
export function liveRecent(list, now = Date.now()) {
  const out = [];
  for (const e of Array.isArray(list) ? list : []) {
    if (!e?.shop?.slug || !Number.isFinite(e.at) || now - e.at > RECENT_HOURS * 3_600_000 || e.at > now + 60_000) continue;
    const gone = e.deal && new Date(e.deal.endsAt).getTime() < now;
    out.push({ ...e, deal: gone ? null : e.deal || null });
  }
  return out.slice(0, RECENT_MAX);
}

export const removeRecent = (list, slug) => (Array.isArray(list) ? list : []).filter((e) => e?.shop?.slug !== slug);

/**
 * Show an entry against the shops the app has just loaded: if its shop is there, use the fresh product (or say it has ended when the
 * product is no longer listed); if the shop isn't in the loaded list, keep what was saved. Returns { shop, deal, ended }.
 */
export function freshEntry(entry, shops) {
  const live = Array.isArray(shops) ? shops.find((s) => s.slug === entry.shop.slug) : null;
  if (!live) return { shop: entry.shop, deal: entry.deal, ended: false };
  const found = entry.deal ? live.deals.find((d) => d.id === entry.deal.id) || null : null;
  // A list that carries only some of a shop's products (lib/feedCore.js) can't say that one is gone: keep what was saved.
  const deal = found || (entry.deal && live.total > live.deals.length ? entry.deal : null);
  return { shop: { ...entry.shop, ...cleanShop(live), distanceKm: live.distanceKm ?? null, hours: live.hours, going: live.going, landmark: live.landmark, entranceUrl: live.entranceUrl }, deal, ended: Boolean(entry.deal) && !deal };
}
