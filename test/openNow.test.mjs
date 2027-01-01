// "Open now" in the customer app: only shops known to be closed leave the list, and the screen can always say how many.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closedNow, hiddenClosed, listedShops, filterShops, tellsHours } from "../lib/nearbyUi.js";
import { NO_OPTS, OPT_KEYS, readOpts } from "../lib/nearbyOptsCore.js";
import { NB, pl } from "../lib/nearbyLang.js";

const NOON = new Date("2027-01-05T12:00:00+05:30"); // a Tuesday
const DAY = { o: "09:00", c: "21:00", x: null };
const NIGHT = { o: "18:00", c: "02:00", x: null };
const shop = (slug, km, hours, o = {}) => ({ slug, name: slug, area: "A", address: "", distanceKm: km, hours, bestPercent: 10, deals: [{ id: slug, name: "Milk", newPrice: 50, oldPrice: 60, percent: 10, category: "grocery", endsAt: "2027-01-09T18:29:59.999Z", ...o }] });
/** As NearbyApp does it. */
function view(shops, now, how = {}) {
  const shut = shops.filter((s) => closedNow(s, now));
  const near = listedShops(shops.filter((s) => !shut.includes(s)), { walk: true, within: false, loc: null, filtering: Boolean(how.q || how.category || how.under != null), ...how });
  return { list: filterShops(near.list, how).map((s) => s.slug), hidden: hiddenClosed(shut, { ...how, fartherHidden: near.fartherHidden }), fartherHidden: near.fartherHidden };
}
const LOC = { lat: 23, lng: 72 };

test("a shop is closed only when its own hours say so", () => {
  assert.equal(closedNow(shop("a", 1, DAY), NOON), false);
  assert.equal(closedNow(shop("a", 1, NIGHT), NOON), true);
  assert.equal(closedNow(shop("a", 1, { ...DAY, x: 2 }), NOON), true); // closed on Tuesdays
  assert.equal(closedNow(shop("a", 1, NIGHT), new Date("2027-01-06T01:30:00+05:30")), false); // past midnight
  assert.equal(closedNow(shop("a", 1, DAY), new Date("2027-01-05T21:00:00+05:30")), true); // the closing minute
  for (const h of [null, undefined, {}, { o: "x", c: "y" }, { o: "09:00", c: "09:00" }]) {
    assert.equal(closedNow({ hours: h }, NOON), false);
    assert.equal(tellsHours({ hours: h }, NOON), false);
  }
  assert.equal(tellsHours(shop("a", 1, NIGHT), NOON), true);
});

test("every shop is either listed, behind the button for farther shops, or counted as hidden", () => {
  const hours = [DAY, NIGHT, null];
  for (const loc of [null, LOC])
    for (const walk of [true, false])
      for (const within of [true, false])
        for (let k = 0; k < 40; k++) {
          const shops = Array.from({ length: 1 + (k % 13) }, (_, i) => shop(`s${i}`, [0.1, 0.3, 2, 30][(i * 7 + k) % 4], hours[(i * 5 + k * 3) % 3]));
          const on = view(shops, NOON, { loc, walk, within });
          const inReach = within && loc ? shops.filter((s) => s.distanceKm <= 10) : shops;
          if (!on.fartherHidden) assert.equal(on.list.length + on.hidden, inReach.length, JSON.stringify({ loc, walk, within, k }));
          for (const s of shops.filter((x) => !x.hours && on.list.length && !on.fartherHidden && inReach.includes(x))) assert.ok(on.list.includes(s.slug));
          const all = view(shops, NOON, { loc, walk: false, within });
          assert.equal(all.list.length + all.hidden, inReach.length); // once the farther ones are asked for, nothing is missing
        }
});

test("the walk limit is about open shops, and never leaves the farther closed ones out in silence", () => {
  const shops = [shop("a", 0.1, DAY), shop("b", 0.2, null), shop("c", 0.3, NIGHT), shop("d", 3, DAY)];
  assert.deepEqual(view(shops, NOON, { loc: LOC }), { list: ["a", "b", "d"], hidden: 1, fartherHidden: false }); // two open ones nearby are too few for the limit
  const far = [shop("a", 0.1, DAY), shop("b", 0.2, DAY), shop("c", 0.3, DAY), shop("d", 3, NIGHT)];
  assert.deepEqual(view(far, NOON, { loc: LOC }), { list: ["a", "b", "c"], hidden: 1, fartherHidden: false }); // no button for farther shops, so d is counted
  assert.deepEqual(view([...far, shop("e", 4, DAY), shop("f", 0.2, NIGHT)], NOON, { loc: LOC }), { list: ["a", "b", "c"], hidden: 1, fartherHidden: true }); // f; d comes with the farther ones
});

test("only closed shops that match the search and the filters are counted", () => {
  const shops = [shop("a", 1, DAY), shop("b", 1, NIGHT), shop("c", 1, NIGHT, { name: "Bread", category: "food", newPrice: 900 })];
  assert.equal(view(shops, NOON, { q: "milk" }).hidden, 1);
  assert.equal(view(shops, NOON, { category: "food" }).hidden, 1);
  assert.equal(view(shops, NOON, { under: 500 }).hidden, 1);
  assert.equal(view(shops, NOON, { q: "chappal" }).hidden, 0);
  assert.equal(view(shops, NOON).hidden, 2);
});

test("both new buttons are off until the admin turns them on", () => {
  for (const k of ["openNow", "report"]) {
    assert.equal(NO_OPTS[k], false);
    assert.equal(readOpts(null)[k], false);
    assert.equal(readOpts({ [OPT_KEYS[k]]: true })[k], true);
  }
  for (const l of ["en", "hi", "gu"]) assert.ok(pl(NB[l], "openHidden", 1).includes("1") && pl(NB[l], "openHidden", 4).includes("4"));
});
