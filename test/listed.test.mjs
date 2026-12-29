import assert from "node:assert/strict";
import { test } from "node:test";
import { listedShops, WALK_KM, WITHIN_KM } from "../lib/nearbyUi.js";

const at = (...km) => km.map((distanceKm, i) => ({ slug: `s${i}`, distanceKm }));
const loc = { lat: 23, lng: 72 };

test("no shop leaves the list unless a limit the screen speaks of leaves it out", () => {
  const sets = [at(), at(0.05, 0.05), at(0.05, 0.1, 0.2), at(0.05, 0.1, 0.2, 2, 30), at(2, 3, 30), at(null, null)];
  for (const shops of sets)
    for (const where of [null, loc])
      for (const walk of [true, false])
        for (const within of [true, false])
          for (const filtering of [true, false]) {
            const r = listedShops(shops, { loc: where, walk, within, filtering });
            for (const s of shops) {
              if (r.list.includes(s)) continue;
              const beyond = (km) => !(Number.isFinite(s.distanceKm) && s.distanceKm <= km);
              const farByChoice = within && Boolean(where) && beyond(WITHIN_KM);
              const farByWalk = r.walkApplied && beyond(WALK_KM);
              assert.ok(farByChoice || (farByWalk && r.fartherHidden), JSON.stringify({ s, walk, within, filtering, where: Boolean(where) }));
            }
          }
});

test("the walk limit needs three near shops, is off while searching, and says when it hides some", () => {
  assert.equal(listedShops(at(0.05, 0.05, 2), { loc }).list.length, 3);
  const some = listedShops(at(0.05, 0.1, 0.2, 2), { loc });
  assert.deepEqual([some.list.length, some.fartherHidden], [3, true]);
  assert.equal(listedShops(at(0.05, 0.1, 0.2), { loc }).fartherHidden, false);
  assert.equal(listedShops(at(0.05, 0.1, 0.2, 2), { loc, filtering: true }).list.length, 4);
  assert.equal(listedShops(at(0.05, 0.1, 0.2, 30), { loc, within: true }).fartherHidden, false); // nothing farther to offer within 10 km
  assert.deepEqual(listedShops(null, { loc }).list, []);
});
