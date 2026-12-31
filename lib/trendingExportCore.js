// The Trending page's downloads, as CSV rows. Pure (no database), so tests can use it.
import { goRate } from "./goingCore.js";
import { MAP_POINTS, pointsOf } from "./trendingCore.js";

const rs = (n) => (n == null ? "" : n);

/** Where a product stands, in words. */
export const statusOf = (p) => (p.hidden ? "Hidden by admin" : p.removed ? "Removed by owner" : p.ended ? "Ended" : "Live");

/**
 * One product, day by day. `p`: { name, shopName, area, status, from, to, oldPrice, newPrice, percent }, `keys`: the day keys (oldest first),
 * `byDay`: Map day -> { likes, unlikes, shares, directions }.
 */
export function productRows(p, keys, byDay, { by = "", at = "" } = {}) {
  const rows = [
    ["Product", p.name],
    [p.shops ? "Shops" : "Shop", p.shopName],
    ["Area", p.area || ""],
    ...(p.names ? [["Written as", p.names]] : []),
    ["Status", p.status],
    ["Listed from", p.from || ""],
    ["Listed until", p.to || ""],
    ["Old price (Rs)", rs(p.oldPrice)],
    ["New price (Rs)", rs(p.newPrice)],
    ["Discount (%)", rs(p.percent)],
    ["Period", `${keys[0]} to ${keys[keys.length - 1]} (${keys.length} days)`],
    ...(at ? [["Downloaded", at + (by ? ` by ${by}` : "")]] : []),
    [],
    ["Date", "Likes", "Likes taken back", "Shares", "Map taps", `Points (likes - taken back + shares + map taps x ${MAP_POINTS})`, "Running total"],
  ];
  let run = 0;
  const sum = { likes: 0, unlikes: 0, shares: 0, directions: 0 };
  for (const day of keys) {
    const r = byDay.get(day) || {};
    const likes = r.likes || 0, unlikes = r.unlikes || 0, shares = r.shares || 0, directions = r.directions || 0;
    const points = pointsOf(r);
    run += points;
    sum.likes += likes;
    sum.unlikes += unlikes;
    sum.shares += shares;
    sum.directions += directions;
    rows.push([day, likes, unlikes, shares, directions, points, run]);
  }
  rows.push(["Total", sum.likes, sum.unlikes, sum.shares, sum.directions, pointsOf(sum), ""]);
  rows.push([]);
  rows.push(["Note", "A map tap: a customer opened the map to the shop from this product (counted per product since 31 December 2026). Opening a product is not part of the ranking, so it is not in this file. Only counts are kept; nobody is identified."]);
  return rows;
}

/** The whole ranked list. `items`: products with the fields the Trending page ranks on, best first; `unranked` follow without a rank. */
export function rankedRows({ ranked, unranked = [], groupOf, productOf, area, keys, minLive, removed }, { by = "", at = "" } = {}) {
  const rows = [
    ["Trending products", `${keys[0]} to ${keys[keys.length - 1]} (${keys.length} days)`],
    ["Ranked by", `likes + shares + map taps x ${MAP_POINTS}, per day listed (a like taken back is subtracted; opening a product is not counted)`],
    ["Only products listed at least", `${minLive} day${minLive === 1 ? "" : "s"} are ranked`],
    ["Removed products", removed ? "included" : "not included"],
    ...(area ? [["Area", area]] : []),
    ...(at ? [["Downloaded", at + (by ? ` by ${by}` : "")]] : []),
    [],
    ["Rank", "Group", "Product", "Shop", "Area", "Status", "Listed from", "Listed until", "Days listed in period", "Likes", "Likes taken back", "Shares", "Map taps", "Points", "Points per day", "Old price (Rs)", "New price (Rs)", "Discount (%)", ...(productOf ? ["Counted as"] : [])],
  ];
  const line = (p, rank) => [rank, rank ? groupOf(p.id) : "Not ranked yet", p.name, p.shopName, p.area || "", statusOf(p), p.from || "", p.to || "", p.liveDays, p.likes, p.unlikes, p.shares, p.directions, p.net, Math.round(p.perDay * 100) / 100, rs(p.oldPrice), rs(p.newPrice), rs(p.percent), ...(productOf ? [productOf(p.id)] : [])];
  ranked.forEach((p, i) => rows.push(line(p, i + 1)));
  for (const p of unranked) rows.push(line(p, ""));
  return rows;
}

/** One line per product, all shops that sell it together, best first. `ranked`, `unranked`: lines of productLine (lib/trendingCore.js). */
export function groupRows({ ranked, unranked = [], groupOf, area, keys, minLive, removed }, { by = "", at = "" } = {}) {
  const rows = [
    ["Trending products", `${keys[0]} to ${keys[keys.length - 1]} (${keys.length} days)`],
    ["One line per product", "names that mean the same product are added up"],
    ["Ranked by", `likes + shares + map taps x ${MAP_POINTS}, per day listed (a like taken back is subtracted; opening a product is not counted), new products pulled towards the average`],
    ["Only products listed at least", `${minLive} day${minLive === 1 ? "" : "s"} are ranked`],
    ["Removed products", removed ? "included" : "not included"],
    ["Area", area || "All areas"],
    ...(at ? [["Downloaded", at + (by ? ` by ${by}` : "")]] : []),
    [],
    ["Rank", "Group", "Product", "Shops", "Listings", "Listed now", "Days listed in period", "Likes", "Likes taken back", "Shares", "Map taps", "Points", "Points per day", "Lowest price (Rs)", "Highest price (Rs)", "Areas (points)", "Written as"],
  ];
  const line = (g, rank) => [rank, rank ? groupOf(g.id) : "Not ranked yet", g.name, g.shops, g.listings, g.live, g.liveDays, g.likes, g.unlikes, g.shares, g.directions, g.net, Math.round(g.perDay * 100) / 100, rs(g.prices?.[0]), rs(g.prices?.[1]), g.where.slice(0, 10).map((w) => `${w.label} (${w.net})`).join("; "), g.names.slice(0, 20).map((n) => n.name).join("; ")];
  ranked.forEach((g, i) => rows.push(line(g, i + 1)));
  for (const g of unranked) rows.push(line(g, ""));
  return rows;
}

/** "Customers going to shops": a day-by-day table, then one line per shop. */
export function goingRows({ keys, series, shops }, { by = "", at = "" } = {}) {
  const came = (series.arrived || []).some(Boolean); // counted while the app had "Guide me" (removed December 2026): its column shows only where there is something in it
  const rows = [
    ["Customers going to shops", `${keys[0]} to ${keys[keys.length - 1]} (${keys.length} days)`],
    ["Counting", "One person counts once per shop per day for each of: opened, directions, call. Nobody is identified."],
    ...(at ? [["Downloaded", at + (by ? ` by ${by}` : "")]] : []),
    [],
    ["Date", "Opened a shop", "Asked for directions", "Called", ...(came ? ["Arrived"] : [])],
  ];
  const tot = { open: 0, directions: 0, call: 0, arrived: 0 };
  keys.forEach((day, i) => {
    const v = { open: series.open[i] || 0, directions: series.directions[i] || 0, call: series.call[i] || 0, arrived: series.arrived?.[i] || 0 };
    for (const k of Object.keys(tot)) tot[k] += v[k];
    rows.push([day, v.open, v.directions, v.call, ...(came ? [v.arrived] : [])]);
  });
  rows.push(["Total", tot.open, tot.directions, tot.call, ...(came ? [tot.arrived] : [])]);
  rows.push([], ["Per shop (most directions first)"]);
  rows.push(["Shop", "Area", "Opened", "Asked for directions", "Called", ...(came ? ["Arrived"] : []), "Went on to directions or call (%)"]);
  for (const s of shops) rows.push([s.name, s.area || "", s.open, s.directions, s.call, ...(came ? [s.arrived || 0] : []), goRate(s.open, s.directions, s.call) ?? ""]);
  return rows;
}
