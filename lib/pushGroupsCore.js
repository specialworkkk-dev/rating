// Cutting the phones of one time of day into groups (no database, so tests can use it). A phone's id is a hash in base64url, so ids are spread evenly
// over the alphabet: a group is simply "all ids from here to there", and nobody has to read them all first.
const ABC = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz"; // in the order the database sorts them
const STEPS = ABC.length ** 2;

export const GROUP_PHONES = 2000;
export const MAX_WORKERS = 20;
export const MAX_TRIES = 3;

const mark = (n) => ABC[Math.floor(n / ABC.length)] + ABC[n % ABC.length];

/** [{ from, to }]: together every id exactly once. "" as `from` or `to` means: from the very first, to the very last. */
export function cutGroups(phones, size = GROUP_PHONES) {
  const n = Math.min(STEPS, Math.max(1, Math.ceil(phones / size)));
  const edge = (i) => (i <= 0 || i >= n ? "" : mark(Math.floor((i * STEPS) / n)));
  return Array.from({ length: n }, (_, i) => ({ from: edge(i), to: edge(i + 1) }));
}

export const inGroup = ({ from, to }) => ({ ...(from ? { $gte: from } : {}), ...(to ? { $lt: to } : {}) });

/** All groups' numbers together. `failed` of a group is only its last try's (the ones still not reached). */
export function sumTotals(list) {
  const out = { sent: 0, nothingNear: 0, why: { noShop: 0, closed: 0, noDeal: 0 }, capped: 0, removed: 0, failed: 0 };
  for (const t of list) {
    for (const k of ["sent", "nothingNear", "capped", "removed", "failed"]) out[k] += t?.[k] || 0;
    for (const k of Object.keys(out.why)) out.why[k] += t?.why?.[k] || 0;
  }
  return out;
}
export const handled = (t) => t.sent + t.nothingNear + t.capped + t.removed;
