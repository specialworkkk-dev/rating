// The last list the customer saw, kept on their phone, so the app opens already filled and then freshens itself.
// Plain functions, no imports, so tests can use them.

export const SNAPSHOT_KEY = "nb_list";
const MAX_AGE_MS = 12 * 3600e3; // older than this, a blank loading screen is more honest than old prices
const MAX_CHARS = 400_000; // never fill the phone's small storage

/** Products that haven't ended yet, and only the shops that still have some. */
export function liveOnly(shops, now = Date.now()) {
  const out = [];
  for (const s of shops || []) {
    const deals = (s.deals || []).filter((d) => new Date(d.endsAt).getTime() >= now);
    if (!deals.length) continue;
    if (deals.length === s.deals.length) {
      out.push(s);
      continue;
    }
    const card = { ...s, deals, bestPercent: deals.reduce((m, d) => Math.max(m, d.percent || 0), 0) || null };
    if (card.total != null) card.total -= s.deals.length - deals.length;
    out.push(card);
  }
  return out;
}

/** The text to store, or null when it is too big. `shorten`: instead of null, keep as many of the first shops as fit. */
export function packSnapshot(shops, now = Date.now(), { shorten = false } = {}) {
  let text = JSON.stringify({ at: now, shops });
  let n = shops?.length || 0;
  while (shorten && text.length > MAX_CHARS && n > 1) {
    n = Math.floor(n * Math.min(0.9, MAX_CHARS / text.length));
    text = JSON.stringify({ at: now, shops: shops.slice(0, Math.max(1, n)) });
  }
  return text.length > MAX_CHARS ? null : text;
}

/** The stored list if it is recent enough (and still-live products only), else null. */
export function readSnapshot(raw, now = Date.now()) {
  try {
    const s = JSON.parse(raw || "null");
    if (!s || !Array.isArray(s.shops) || !Number.isFinite(s.at) || now - s.at > MAX_AGE_MS || s.at > now + 60_000) return null;
    const shops = liveOnly(s.shops, now);
    return shops.length ? shops : null;
  } catch {
    return null;
  }
}
