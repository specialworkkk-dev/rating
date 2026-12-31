// Pure rules for counting what customers do with one product (no database, so tests can use it).
export const REACT_KINDS = ["like", "unlike", "share", "click", "directions"];

/**
 * The record id that makes a person count once. A like is one per person until they un-like; a click, a share or a tap on Directions
 * (the map) from this product is one per person per day. Returns null for a kind that has no record.
 */
export function reactionId(dealId, kind, day, whoHash) {
  if (kind === "like" || kind === "unlike") return `${dealId}:like:${whoHash}`;
  if (kind === "click" || kind === "share" || kind === "directions") return `${dealId}:${kind}:${day}:${whoHash}`;
  return null;
}

/** { [dealId]: { likes, shares, clicks } } from grouped rows [{ _id: { d, k }, n }]; every asked-for product is present, with zeros. */
export function tally(ids, rows) {
  const out = Object.fromEntries(ids.map((id) => [String(id), { likes: 0, shares: 0, clicks: 0 }]));
  const field = { like: "likes", share: "shares", click: "clicks" };
  for (const r of rows) {
    const o = out[String(r._id.d)];
    if (o && field[r._id.k]) o[field[r._id.k]] = r.n;
  }
  return out;
}
