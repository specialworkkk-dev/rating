import assert from "node:assert/strict";
import { test } from "node:test";
import { searchIndex, searchRows } from "../lib/searchCore.js";
import { matchesQuery } from "../lib/dealsCore.js";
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
  for (const [said, want] of [["tometo", "tomato"], ["ટોમેટો", "tomato"], ["onoin", "onion"], ["tometoes", "tomato"]]) {
    assert.equal(fixQuery(said, W)[0], want, said);
    assert.ok(W.all.includes(want), "and a search for it finds the product");
  }
});

test("numbers, sizes and words with a sign in them do not stop the correction", () => {
  const W = vocabulary(["Onion 1 kg", "T-shirt cotton", "Men's kurti", "Tomato 500g"]);
  for (const [said, want] of [["onoin 1 kg", "onion 1 kg"], ["onoin 1kg", "onion 1 kg"], ["t-shirt coton", "t shirt cotton"], ["tshirt", "t-shirt"], ["men's kurit", "men's kurti"], ["tometo 500g", "tomato 500 g"]]) assert.equal(fixQuery(said, W)[0], want, said);
  for (const fine of ["t-shirt", "men's kurti", "onion 1 kg"]) assert.deepEqual(fixQuery(fine, W), [], fine);
});

test("a brand of two words, however the phone or the shop writes it", () => {
  for (const name of ["Coca cola", "Coca-Cola 500ml", "Cocacola", "Coco cola", "Cold drink COCA  COLA 1 L"]) {
    const W = vocabulary([name, "Apple", "Dress", "Makens", "Red onion"]);
    for (const said of ["coca cola", "Coca-Cola", "Coca‑Cola", "cocacola", "Coca-Cola.", "कोका कोला", "कोका-कोला", "કોકા કોલા", "કોકાકોલા"]) {
      const ok = matchesQuery(said, name) || fixQuery(said, W).some((f) => matchesQuery(f, name));
      assert.ok(ok, `${said} finds ${name}`);
    }
  }
  const W = vocabulary(["Toothpaste", "T-shirt", "7-Up 1 L", "Dairy Milk"]);
  assert.ok(matchesQuery("tooth paste", "Toothpaste") && matchesQuery("t shirt", "T-shirt") && matchesQuery("7 up", "7-Up 1 L"));
  assert.equal(fixQuery("dairymilk", W)[0], "dairy milk");
  for (const q of ["pepsi cola", "orange juice", "coca cola"]) assert.deepEqual(fixQuery(q, W), [], q);
});

test("slips counts missing, extra, wrong and swapped letters", () => {
  assert.equal(slips("tomato", "tomato", 2), 0);
  assert.equal(slips("tomto", "tomato", 2), 1);
  assert.equal(slips("onoin", "onion", 2), 1);
  assert.equal(slips("tomato", "carrot", 2), 3);
});

test("the search in memory: all the words, the type and the price on one product, nearest first", () => {
  const card = (n, lat, deals) => ({ _id: `id${n}`, name: `Shop ${n}`, area: "Bopal", address: "", lat, lng: 72.5, deals: deals.map(([name, category, newPrice]) => ({ name, category, newPrice, percent: 10 })) });
  const index = searchIndex();
  const cards = [card(1, 23.05, [["Tomato", "vegetables", 40], ["Kurti", "fashion", 900]]), card(2, 23.01, [["Tomato", "vegetables", 60]]), card(3, 23.02, [["Kurti", "fashion", 300]])];
  cards.forEach(index.add);
  const rows = index.done();
  const ask = (x) => searchRows(rows, { cell: { cx: 1450, cy: 460 }, ...x }).map((c) => c.name).sort();
  const names = (x) => searchRows(rows, x).map((c) => c.name).sort();
  assert.deepEqual(names({ q: "tomato" }), ["Shop 1", "Shop 2"]);
  assert.deepEqual(names({ q: "tomato kurti" }), ["Shop 1"]);
  assert.deepEqual(names({ category: "fashion", under: 500 }), ["Shop 3"]);
  assert.deepEqual(names({ q: "zzz" }), []);
  assert.equal(names({ q: "bopal", n: 2 }).length, 2);
  const all = cards;
  for (const q of ["", "tomato", "kurti", "tomato kurti", "shop tomato", "1 kurti bopal", "zz"]) for (const category of ["", "fashion", "vegetables"]) for (const under of [null, 50, 500]) assert.deepEqual(names({ q, category, under }), filterShops(all, { q, category, under }).map((c) => c.name).sort(), `as the phone: ${q}|${category}|${under}`);
  assert.deepEqual(ask({ q: "tomato" }), ["Shop 1", "Shop 2"], "words look everywhere");
});

test("what a phone in Hindi or Gujarati writes finds the English name, however it is spelled", () => {
  const W = vocabulary(["Satellite", "Phone cover", "Fast food", "Apple", "School bags", "Mobile", "Shirt", "Jeans", "Shoes", "Burger", "Butter", "Chocolate", "Ice cream", "Wrist watch", "Charger", "Headphone", "Cake", "Juice", "Rice", "Soap", "Toys", "T-shirt", "Saree", "Cold drink", "Khaman", "Leather belt", "Bike", "Flower pot", "Tyre"]);
  const pairs = `સેટેલાઇટ सैटेलाइट satellite|ફોન फोन phone|ફૂડ फूड food|એપલ एप्पल apple|બેગ્સ बैग्स bags|બેગ बैग bag|મોબાઇલ मोबाइल mobile|શર્ટ शर्ट shirt|જીન્સ जींस jeans|શૂઝ शूज shoes|બર્ગર बर्गर burger|બટર बटर butter|ચોકલેટ चॉकलेट chocolate|આઈસ્ક્રીમ आइसक्रीम ice cream|વોચ वॉच watch|ચાર્જર चार्जर charger|હેડફોન हेडफोन headphone|કેક केक cake|જ્યુસ जूस juice|રાઈસ राइस rice|સોપ सोप soap|ટોયઝ टॉयज toys|ટી-શર્ટ टी-शर्ट t-shirt|સાડી साड़ी saree|ખમણ खमन khaman|લેધર लेदर leather|બાઈક बाइक bike|ફ્લાવર फ्लावर flower|ટાયર टायर tyre`;
  for (const line of pairs.split("|")) {
    const [gu, hi, ...en] = line.split(" ");
    for (const said of [gu, hi]) assert.ok(fixQuery(said, W).slice(0, 2).some((f) => f === en.join(" ") || (en[0] === "bag" && f.startsWith("bag"))), `${said} finds ${en.join(" ")}: ${fixQuery(said, W)}`);
  }
  assert.equal(fixQuery("બ્લેક શર્ટ", vocabulary(["Black shirt"]))[0], "black shirt", "two words");
  assert.equal(fixQuery("phone", vocabulary(["ફોન કવર"]))[0], "ફોન", "and the other way round");
});

test("a Hindi or Gujarati word is not taken for an English one that means something else", () => {
  const W = vocabulary("Apple Chair Bat Ball Doll Candy Kurti Rakhi Cap Car Bike Cake Cook Shirt Short Milk Silk Pen Pan Pillow Table Towel Sofa Soap Soup Mask Lamp Light Gold Glass".split(" "));
  for (const said of "सेब अचार भात भेल दाल खांड कुर्सी आम केला प्याज आलू दूध दही चावल नमक पानी चाय जूते चप्पल घड़ी साबुन चादर किताब गेंद कागज બટાકા ડુંગળી લસણ આદુ કાકડી ગાજર છાશ ખાંડ તેલ કપડાં ચંપલ સાબુ દવા કેરી દાડમ પતંગ".split(" ")) assert.deepEqual(fixQuery(said, W), [], said);
});
