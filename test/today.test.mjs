// "I am here today" and "Sold out today" (lari wala): both end by themselves at midnight in India, and nothing ever leaves a list because of them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hereToday, soldLast, soldToday } from "../lib/todayCore.js";
import { istToday } from "../lib/dealsCore.js";
import { lariOpts, NO_OPTS, OPT_KEYS, readOpts } from "../lib/nearbyOptsCore.js";
import { emptyTaste, istDayNum, rankFeed, trimCards } from "../lib/feedCore.js";
import { flattenDeals, pickStrips, sheetShop, todaysPick } from "../lib/nearbyUi.js";
import { pickForSlot } from "../lib/nearbyPushCore.js";
import { addRecent, cleanDeal, freshEntry } from "../lib/recentCore.js";
import { NB } from "../lib/nearbyLang.js";
import { tr } from "../lib/ownerLang.js";

const NOON = new Date("2027-01-05T12:00:00+05:30");
const TODAY = "2027-01-05";
const end = "2027-01-09T18:29:59.999Z";
const deal = (id, o = {}) => ({ id, name: `P ${id}`, newPrice: 10, oldPrice: 20, percent: 50, category: "vegetables", endsAt: end, addedAt: "2027-01-04T06:00:00Z", ...o });
const shop = (slug, deals, o = {}) => ({ slug, name: slug, area: "A", lat: 23.03, lng: 72.52, distanceKm: 0.5, hours: null, deals, ...o });

test("sold out counts for its own India day only", () => {
  const d = { soldOn: TODAY };
  assert.equal(soldToday(d, NOON), true);
  assert.equal(soldToday(d, new Date("2027-01-05T23:59:59+05:30")), true);
  assert.equal(soldToday(d, new Date("2027-01-06T00:00:00+05:30")), false);
  assert.equal(soldToday(d, new Date("2027-01-04T23:59:59+05:30")), false);
  for (const x of [null, undefined, {}, { soldOn: "" }, { soldOn: null }]) assert.equal(soldToday(x, NOON), false);
});

test("the place counts as updated today until midnight in India", () => {
  const at = "2027-01-05T03:40:00.000Z"; // 9:10 AM
  assert.equal(hereToday(at, NOON), true);
  assert.equal(hereToday(at, new Date("2027-01-06T00:00:00+05:30")), false);
  assert.equal(hereToday("2027-01-04T18:31:00Z", NOON), true); // 00:01 in India
  assert.equal(hereToday("2027-01-04T18:29:00Z", NOON), false); // 23:59 the day before
  for (const x of [null, undefined, "", "rubbish"]) assert.equal(hereToday(x, NOON), false);
});

test("sold-out products go after the others, none is lost, and nothing moves when none is sold out", () => {
  const list = [deal("a", { soldOn: TODAY }), deal("b"), deal("c", { soldOn: TODAY }), deal("d")];
  assert.deepEqual(soldLast(list, NOON).map((d) => d.id), ["b", "d", "a", "c"]);
  const plain = [deal("a"), deal("b", { soldOn: "2027-01-04" })];
  assert.equal(soldLast(plain, NOON), plain);
});

test("the feed shows the same products with or without a sold-out one", () => {
  const ids = Array.from({ length: 14 }, (_, i) => `p${i}`);
  const clean = [shop("one", ids.map((id) => deal(id)))];
  const sold = [shop("one", ids.map((id) => deal(id, id === "p0" ? { soldOn: TODAY } : {})))];
  const taste = emptyTaste(istDayNum(NOON.getTime()));
  for (const sort of ["rec", "near", "top", "ending", "newest"]) {
    const a = rankFeed(clean, taste, { now: NOON.getTime(), sort }).map((d) => d.id);
    const b = rankFeed(sold, taste, { now: NOON.getTime(), sort }).map((d) => d.id);
    assert.deepEqual([...b].sort(), [...a].sort(), sort);
  }
  const few = [shop("one", [deal("a", { soldOn: TODAY, percent: 50 }), deal("b", { percent: 10 })])];
  assert.deepEqual(rankFeed(few, taste, { now: NOON.getTime() }).map((d) => d.id), ["b", "a"]);
  assert.equal(trimCards(sold, NOON.getTime())[0].total, 14);
});

test("today's pick and the strips suggest what can be bought", () => {
  const a = shop("near", [deal("x", { soldOn: TODAY, percent: 90 })], { distanceKm: 0.1 });
  const b = shop("far", [deal("y")], { distanceKm: 0.6 });
  assert.equal(todaysPick([a, b], NOON).deal.id, "y");
  assert.equal(todaysPick([a], NOON), null);
  const s = pickStrips([a, b], NOON);
  assert.deepEqual(s.top.map((d) => d.id), ["y", "x"]);
  assert.equal(flattenDeals([a, b]).length, 2);
});

test("a notification is never about a sold-out product", () => {
  const at = { lat: 23.03, lng: 72.52 };
  const ask = (deals) => pickForSlot({ shops: [shop("s", deals)], at, category: "vegetables", seed: "a", now: NOON });
  assert.equal(ask([deal("x", { soldOn: TODAY, percent: 90 }), deal("y")]).deal.id, "y");
  assert.equal(ask([deal("x", { soldOn: TODAY })]), null);
  assert.equal(ask([deal("x", { soldOn: "2027-01-04" })]).deal.id, "x");
});

test("the copies kept on the phone carry the day, and the sheet knows when the lari came", () => {
  assert.equal(cleanDeal(deal("a", { soldOn: TODAY })).soldOn, TODAY);
  assert.equal("soldOn" in cleanDeal(deal("a")), false);
  const at = "2027-01-05T03:40:00.000Z";
  assert.equal(sheetShop(shop("s", [], { hereAt: at })).hereAt, at);
  assert.equal("hereAt" in sheetShop(shop("s", [])), false);
  const live = shop("s", [deal("a", { soldOn: TODAY })], { hereAt: at });
  const e = addRecent([], live, deal("a"), NOON.getTime())[0];
  const f = freshEntry(e, [live], undefined, NOON.getTime());
  assert.equal(f.shop.hereAt, at);
  assert.equal(f.deal.soldOn, TODAY);
});

test("both are off until the admin turns them on, and a shop's own trial switch does not turn them on", () => {
  assert.equal(NO_OPTS.lariHere, false);
  assert.equal(NO_OPTS.soldOut, false);
  const trial = lariOpts(NO_OPTS, true);
  assert.deepEqual([trial.first, trial.here, trial.sold], [true, false, false]);
  const on = lariOpts(readOpts({ [OPT_KEYS.lariHere]: true, [OPT_KEYS.soldOut]: true }));
  assert.deepEqual([on.here, on.sold, on.first], [true, true, false]);
});

test("the words are there in every language, with their blanks", () => {
  for (const l of ["en", "hi", "gu"]) {
    for (const k of ["hereAt", "soldOut", "soldBack"]) assert.ok(NB[l][k], `${l} ${k}`);
    assert.ok(NB[l].hereAt.includes("{t}"));
    const w = tr(l);
    for (const k of ["dlHere", "dlHereTitle", "dlHereHint", "dlHereSees", "dlHereAgain", "dlHereMoved", "dlHereRight", "dlHereLm", "dlSold", "dlSoldOn", "dlSoldLast", "dlSoldBack"]) assert.ok(w[k] && (l === "en" || w[k] !== tr("en")[k]), `${l} ${k}`);
    assert.ok(w.dlHereSees.includes("{t}") && w.dlHereLm.includes("{x}"));
  }
  assert.equal(istToday(NOON), TODAY);
});
