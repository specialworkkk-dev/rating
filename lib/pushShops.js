// The shops a notification can be about, for a run that may go through very many phones: every shop is read once, and the products of a square
// once, when the first phone near it comes along. A phone then gets just the shops around it to choose from (lib/nearbyPushCore.js chooses).
import { cellKey, cellOf } from "@/lib/dealsArea";
import { hoursStatus } from "@/lib/dealsHours";
import { cardsForShops, listableShops } from "@/lib/deals";
import { NEAR_KM } from "@/lib/nearbyPushCore";
import { soldToday } from "@/lib/todayCore";
import { notifyCategory } from "@/lib/vegCore";

const TRIES = 3;
const LAT_REACH = (NEAR_KM * 1.02) / 111; // degrees; a little more than needed, the exact distance is checked when choosing
const lngReach = (lat) => LAT_REACH / Math.cos((lat * Math.PI) / 180);

/** Only what choosing and the message need: the best few products of this kind (the best one is what gets sent). A shop without one stays: it tells the admin why nobody got anything. */
function slim(card, category) {
  const best = card.deals.filter((d) => notifyCategory(d, card.veg) === category && !soldToday(d)).sort((a, b) => (b.percent || 0) - (a.percent || 0) || new Date(a.endsAt) - new Date(b.endsAt));
  const { slug, name, logoUrl, lat, lng, hours, veg } = card;
  return { slug, name, logoUrl, lat, lng, hours, veg, deals: best.slice(0, 3) };
}

/** `around(loc)` gives { near, open }: every shop close to the phone that sells something now, and of those the ones open now with a product of this kind. Throws when the database doesn't answer. */
export function shopsForPush(category) {
  let squares = null; // a promise of Map(square -> shops)
  const cards = new Map(); // square -> { shops: a promise of cards, tries, openAt, open }

  const allSquares = () =>
    (squares ||= listableShops()
      .then((shops) => {
        const by = new Map();
        for (const s of shops) {
          const c = cellOf(s.dealsLocation.lat, s.dealsLocation.lng);
          const k = c && cellKey(c);
          if (k) by.has(k) ? by.get(k).push(s) : by.set(k, [s]);
        }
        return by;
      })
      .catch((e) => {
        squares = null; // the next phone tries again
        throw e;
      }));

  async function square(k, now) {
    const shops = (await allSquares()).get(k);
    if (!shops) return null;
    let sq = cards.get(k);
    if (!sq) cards.set(k, (sq = { shops: null, tries: 0, openAt: -1, open: [] }));
    if (!sq.shops) {
      if (sq.tries >= TRIES) throw new Error("the shops of a square could not be read");
      sq.tries += 1;
      sq.shops = cardsForShops(shops).then((list) => list.map((c) => slim(c, category)));
      sq.shops.catch(() => (sq.shops = null));
    }
    const all = await sq.shops;
    const minute = Math.floor(now.getTime() / 60_000);
    if (sq.openAt !== minute) {
      // Whether a shop is open is worked out once a minute for the square, not once for every phone. (Without hours it always counts as open.)
      sq.open = all.filter((s) => s.deals.length && hoursStatus(s.hours, now)?.open !== false).map((s) => ({ ...s, hours: null }));
      sq.openAt = minute;
    }
    return { all, open: sq.open };
  }

  return async function around(loc, now) {
    const near = [];
    const open = [];
    const c = cellOf(loc.lat, loc.lng);
    if (!c) return { near, open };
    const dLng = lngReach(loc.lat);
    const close = (s) => Math.abs(s.lat - loc.lat) <= LAT_REACH && Math.abs(s.lng - loc.lng) <= dLng;
    const keys = [];
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) keys.push(cellKey({ cx: c.cx + x, cy: c.cy + y })); // a square is wider than NEAR_KM: these nine hold everything
    for (const sq of await Promise.all(keys.map((k) => square(k, now)))) {
      if (!sq) continue;
      for (const s of sq.all) if (close(s)) near.push(s);
      for (const s of sq.open) if (close(s)) open.push(s);
    }
    return { near, open };
  };
}
