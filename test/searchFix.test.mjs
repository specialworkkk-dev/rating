import assert from "node:assert/strict";
import { test } from "node:test";
import { inOrder, searchRow, searchRows } from "../lib/searchCore.js";
import { filterShops } from "../lib/nearbyUi.js";
import { fixQuery, slips, vocabulary } from "../lib/searchFix.js";

const V = vocabulary(["Tomato 1 kg", "Tomato local", "Red onion", "Potato 2 kg", "Kesar mango", "Cotton kurti", "Pyaaz", "Basmati rice", "Silk saree", "ટામેટા", "Shree Ganesh Kirana", "Amul milk 1 L", "Strawberry box"]);
const first = (q) => fixQuery(q, V)[0] || "";

test("typing mistakes: the closest word that is in the app", () => {
  assert.equal(first("tometo"), "tomato");
  assert.equal(first("Tomatto"), "tomato");
  assert.equal(first("onoin"), "onion");
  assert.equal(first("pyaj"), "pyaaz");
  assert.equal(first("mnago"), "mango");
  assert.equal(first("strwbery"), "strawberry");
  assert.equal(first("ટામટા"), "ટામેટા");
  assert.equal(first("red onoin"), "red onion", "the right word stays");
});

test("typing mistakes: nothing is guessed when it is not clear", () => {
  for (const q of ["tomato", "toma", "silk saree", "xyzzyq", "abc", "12345", "", "bilk", "tometo qqqqqq"]) assert.deepEqual(fixQuery(q, V), [], q);
  assert.deepEqual(fixQuery("tometo", vocabulary([])), []);
});

test("English words said in Hindi or Gujarati, as the phone writes them", () => {
  const W = vocabulary(["Tomato 1 kg", "Potato", "Banana", "Amul milk", "Cotton kurti", "Phone cover"]);
  for (const [said, want] of [["टोमेटो", "tomato"], ["पोटैटो", "potato"], ["बनाना", "banana"], ["मिल्क", "milk"], ["कुर्ती", "kurti"], ["ટોમેટો", "tomato"], ["પોટેટો", "potato"]]) assert.equal(fixQuery(said, W)[0], want, said);
  for (const said of ["टमाटर", "साबुन", "चावल", "दूध"]) assert.deepEqual(fixQuery(said, W), [], said);
});

test("a shop that typed the plural is found by the single word", () => {
  const W = vocabulary(["Fresh tomatoes 1 kg", "Red onions", "Glass boxes", "Fresh berries"]);
  for (const [said, want] of [["tometo", "tomato"], ["ટોમેટો", "tomato"], ["onoin", "onion"], ["tometoes", "tomatoes"]]) {
    assert.equal(fixQuery(said, W)[0], want, said);
    assert.ok(W.all.includes(want), "and a search for it finds the product");
  }
});

test("numbers, sizes and words with a sign in them do not stop the correction", () => {
  const W = vocabulary(["Onion 1 kg", "T-shirt cotton", "Men's kurti", "Tomato 500g"]);
  for (const [said, want] of [["onoin 1 kg", "onion 1 kg"], ["onoin 1kg", "onion 1 kg"], ["t-shirt coton", "t-shirt cotton"], ["tshirt", "t-shirt"], ["men's kurit", "men's kurti"], ["tometo 500g", "tomato 500 g"]]) assert.equal(fixQuery(said, W)[0], want, said);
  for (const fine of ["t-shirt", "men's kurti", "onion 1 kg"]) assert.deepEqual(fixQuery(fine, W), [], fine);
});

test("slips counts missing, extra, wrong and swapped letters", () => {
  assert.equal(slips("tomato", "tomato", 2), 0);
  assert.equal(slips("tomto", "tomato", 2), 1);
  assert.equal(slips("onoin", "onion", 2), 1);
  assert.equal(slips("tomato", "carrot", 2), 3);
});

test("the search in memory: all the words, the type and the price on one product, nearest first", () => {
  const card = (n, lat, deals) => ({ _id: `id${n}`, name: `Shop ${n}`, area: "Bopal", address: "", lat, lng: 72.5, deals: deals.map(([name, category, newPrice]) => ({ name, category, newPrice, percent: 10 })) });
  const rows = inOrder([card(1, 23.05, [["Tomato", "vegetables", 40], ["Kurti", "fashion", 900]]), card(2, 23.01, [["Tomato", "vegetables", 60]]), card(3, 23.02, [["Kurti", "fashion", 300]])].map(searchRow));
  const ask = (x) => searchRows(rows, { cell: { cx: 1450, cy: 460 }, ...x }).map((c) => c.name).sort();
  const names = (x) => searchRows(rows, x).map((c) => c.name).sort();
  assert.deepEqual(names({ q: "tomato" }), ["Shop 1", "Shop 2"]);
  assert.deepEqual(names({ q: "tomato kurti" }), ["Shop 1"]);
  assert.deepEqual(names({ category: "fashion", under: 500 }), ["Shop 3"]);
  assert.deepEqual(names({ q: "zzz" }), []);
  assert.equal(names({ q: "bopal", n: 2 }).length, 2);
  const all = rows.map((r) => r.card);
  for (const q of ["", "tomato", "kurti", "tomato kurti", "shop tomato", "1 kurti bopal", "zz"]) for (const category of ["", "fashion", "vegetables"]) for (const under of [null, 50, 500]) assert.deepEqual(names({ q, category, under }), filterShops(all, { q, category, under }).map((c) => c.name).sort(), `as the phone: ${q}|${category}|${under}`);
  assert.deepEqual(ask({ q: "tomato" }), ["Shop 1", "Shop 2"], "words look everywhere");
});
