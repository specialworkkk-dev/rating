import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { groupNames, oneOff, productOf, sound, toLatin } from "../lib/productNameCore.js";
import { regionsOf } from "../lib/regionCore.js";
import { pickGroups, productLine, rankProducts, scoreOf, windowKeys, withScores } from "../lib/trendingCore.js";

const label = (n, c) => productOf(n, c).label;

test("one product, however it is written", () => {
  for (const n of ["Apple", "Kashmiri apple", "kashimir apple", "aple 1kg", "FRESH APPLES!!", "Apple (Shimla) ₹120/kg", "apple kashmiri", "सेब", "સફરજન", "Safarjan taja", "Apple - best quality", "Apple fruit"]) assert.equal(label(n), "Apple", n);
  for (const n of ["Tomato", "tamatar", "tamaatar", "ટામેટા", "टमाटर", "Tamatar (ટામેટા)", "tometo 2 kilo"]) assert.equal(label(n), "Tomato", n);
  for (const n of ["cover for mobile", "Mobile cover iphone 13", "phone kavar", "back cover"]) assert.equal(label(n), "Phone cover", n);
});

test("a thing made from it, or another thing with that word, is another product", () => {
  const want = { "Apple juice": "Juice", "juice apple": "Juice", "Custard apple": "Custard apple", "Pine apple": "Pineapple", "Apple iPhone charger": "Charger", "Mango pickle": "Pickle", "Burger cheese": "Burger", "Tomato ketchup": "Ketchup", "Hair oil": "Hair oil", "Sing tel": "Groundnut oil", "Pillow cover": "Pillow cover", "Onion 10 kg bag": "Onion", "Pani puri ragda wali": "Pani puri" };
  for (const [n, l] of Object.entries(want)) assert.equal(label(n), l, n);
  assert.equal(label("Potato & onion"), "Onion + Potato");
  assert.equal(label("Kanda bataka"), "Onion + Potato");
  assert.notEqual(productOf("Apple", "electronics").key, productOf("Apple", "vegetables").key); // not the fruit
  assert.equal(label("Apple", "grocery"), "Apple");
});

test("names it doesn't know keep their own words, and join each other when they surely mean the same", () => {
  const g = groupNames(["Zari dupion", "Dupion", "dupion 5 meter", "Quillfish deluxe", "Quillfish", "Blorptastic gadget", "Blorptastik gadget", "Red", "", "₹99", "!!!", "x".repeat(60)].map((name) => ({ name })));
  const of = (n) => [...g.values()].find((x) => x.items.some((i) => i.name === n));
  assert.equal(of("Zari dupion"), of("Dupion"));
  assert.equal(of("Dupion").items.length, 3);
  assert.equal(of("Quillfish deluxe"), of("Quillfish"));
  assert.equal(of("Blorptastic gadget"), of("Blorptastik gadget"));
  assert.notEqual(of("Red"), of("₹99"));
  assert.equal([...g.values()].reduce((t, x) => t + x.items.length, 0), 12, "nothing is lost");
});

test("sounds: scripts and spellings meet", () => {
  assert.equal(toLatin("સફરજન"), "safarjan");
  assert.equal(sound("pyaaz"), sound("प्याज"));
  assert.equal(sound("bhindi"), sound("भिंडी"));
  assert.equal(sound("keri"), sound("કેરી"));
  assert.ok(oneOff("onion", "onoin") && oneOff("apple", "aple") && !oneOff("banana", "orange"));
});

test("three sets of names written by somebody who had not seen the rules", () => {
  for (const set of JSON.parse(fs.readFileSync(new URL("./productNames.json", import.meta.url)))) {
    const items = set.map(([name, category, group]) => ({ name, category, group }));
    let right = 0;
    const best = new Map(); // of each true product: the biggest line it is in
    const lines = [...groupNames(items).values()];
    for (const l of lines) {
      const n = {};
      for (const i of l.items) n[i.group] = (n[i.group] || 0) + 1;
      const [top, c] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
      best.set(top, Math.max(best.get(top) || 0, c));
    }
    for (const c of best.values()) right += c;
    assert.ok(right / items.length >= 0.96, `${right} of ${items.length}`);
  }
});

test("areas: spellings and scripts of one place are one when their shops are close; two places with a like name stay two", () => {
  const at = (lat, lng) => ({ lat, lng });
  const { of, list } = regionsOf([
    { id: 1, area: "Bopal, Ahmedabad", ...at(23.033, 72.463) }, { id: 2, area: "bopal", ...at(23.035, 72.465) }, { id: 3, area: "બોપલ", ...at(23.034, 72.466) },
    { id: 4, area: "South Bopal, Ahmedabad", ...at(23.02, 72.46) },
    { id: 5, area: "Iskcon", ...at(23.027, 72.507) }, { id: 6, area: "Iskon cross road, Ahmedabad", ...at(23.028, 72.508) }, { id: 7, area: "Iscon char rasta", ...at(23.027, 72.506) },
    { id: 8, area: "Satellite, Ahmedabad", ...at(23.03, 72.52) }, { id: 9, area: "Satelite", ...at(23.031, 72.521) },
    { id: 10, area: "Ramnagar", ...at(23.09, 72.59) }, { id: 11, area: "Rajnagar", ...at(23.0, 72.56) },
    { id: 12, area: "Sector 21, Gandhinagar", ...at(23.23, 72.66) }, { id: 13, area: "Sector 22, Gandhinagar", ...at(23.235, 72.655) }, { id: 14, area: "" },
  ]);
  const k = (id) => of.get(id).key;
  assert.ok(k(1) === k(2) && k(2) === k(3) && k(5) === k(6) && k(6) === k(7) && k(8) === k(9));
  assert.equal(new Set([1, 4, 5, 8, 10, 11, 12, 13, 14].map(k)).size, 9);
  assert.equal(of.get(3).label, "Bopal");
  assert.equal(list.at(-1).label, "No area written");
  assert.equal(list.reduce((t, r) => t + r.shops, 0), 14);
});

test("five shops with apples are one line, with everything added up and no day counted twice", () => {
  const keys = windowKeys("2027-01-10", 7);
  const it = (id, name, shop, likes, shares, from, to) => ({ id, name, shopId: shop, shopName: shop, region: { key: shop < "s3" ? "a" : "b", label: shop < "s3" ? "Bopal" : "Iskon" }, from, to, imageUrl: null, newPrice: 100 + likes, ...scoreOf({ likes, shares }, 3) });
  const items = [it("1", "Kashmiri apple", "s1", 5, 1, "2027-01-04", "2027-01-06"), it("2", "apple", "s2", 3, 0, "2027-01-05", "2027-01-08"), it("3", "સફરજન", "s3", 9, 2, "2027-01-08", "2027-01-08")];
  const [g] = [...groupNames(items).values()];
  const l = productLine(g, keys);
  assert.deepEqual([l.name, l.likes, l.shares, l.net, l.shops, l.listings, l.liveDays, l.perDay], ["Apple", 17, 3, 20, 3, 3, 5, 4]);
  assert.deepEqual(l.where.map((w) => [w.label, w.net, w.shops]), [["Iskon", 11, 1], ["Bopal", 9, 2]]);
  assert.deepEqual(l.prices, [103, 109]);
  assert.equal(l.items[0].id, "3");
});

test("ranking: a few likes in the first days don't beat a month of them; without likes nothing is most or medium", () => {
  const P = (name, net, liveDays) => ({ id: name, name, net, liveDays, perDay: net / liveDays });
  const order = (l) => rankProducts(withScores(l), 1).ranked.map((p) => p.name);
  assert.deepEqual(order([P("new", 4, 3), P("proven", 36, 30), P("weak", 3, 30), P("none", 0, 1)]), ["proven", "new", "weak", "none"]);
  assert.equal(order([P("new", 30, 3), P("proven", 36, 30)])[0], "new", "a real rush still wins");
  const g = pickGroups([P("a", 9, 3), P("b", 1, 3), ...Array.from({ length: 28 }, (_, i) => P(`z${i}`, 0, 3))]);
  assert.deepEqual([g.top.map((p) => p.name), g.mid.length, g.low.length], [["a", "b"], 0, 5]);
});

test("things that used to be taken for another product", () => {
  const want = { "Ganesh murti": "Murti", "Door toran": "Toran", "Carrom board": "Carrom", Gulal: "Gulal", Ghado: "Pot", Ghadi: "Watch", "Non stick pan": "Pan", "Meetha pan": "Paan", "Pooja thali": "Pooja thali", "Gujarati thali": "Thali", "Car cover": "Car cover", "Remote car": "Toy car", "Wood apple": "Wood apple", Carrot: "Carrot", Murgi: "Chicken", Gulab: "Rose" };
  for (const [n, l] of Object.entries(want)) assert.equal(label(n), l, n);
});
