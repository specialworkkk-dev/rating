// The "Customers going to shops" part of the admin Trending page: turns the day-by-day tap records into graph lines and a shop ranking.
// Pure (no database). A tap record is one person, one shop, one day, one kind (open / directions / call).

/** One number per day key for one kind, from rows [{ day, kind, n }]. Days with no taps are 0. */
export function kindSeries(rows, keys, kind) {
  const by = new Map();
  for (const r of rows) if (r.kind === kind) by.set(r.day, (by.get(r.day) || 0) + (r.n || 0));
  return keys.map((k) => by.get(k) || 0);
}

export const sum = (values) => values.reduce((a, b) => a + b, 0);

/** From rows [{ shopId, kind, n }]: one line per shop { shopId, open, directions, call, arrived }. */
export function shopTotals(rows) {
  const by = new Map();
  for (const r of rows) {
    const id = String(r.shopId);
    const t = by.get(id) || by.set(id, { shopId: id, open: 0, directions: 0, call: 0, arrived: 0 }).get(id);
    if (r.kind in t) t[r.kind] += r.n || 0;
  }
  return [...by.values()];
}

/** The shops people go to most: most directions first, then calls, then opens, then id (so the order never jumps about). Shops with no directions or calls are left out. */
export function topShops(totals, per = 5) {
  return totals
    .filter((t) => t.directions > 0 || t.call > 0)
    .sort((a, b) => b.directions - a.directions || b.call - a.call || b.open - a.open || a.shopId.localeCompare(b.shopId))
    .slice(0, per);
}

/** Of the people who opened shops, how many (in %) went on to ask for directions or call. null when nobody opened one. */
export function goRate(open, directions, call) {
  return open > 0 ? Math.min(100, Math.round(((directions + call) / open) * 100)) : null;
}
