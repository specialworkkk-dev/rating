import test from "node:test";
import assert from "node:assert/strict";
import { looksLikeVeg, notifyCategory } from "../lib/vegCore.js";
import { pickForSlot } from "../lib/nearbyPushCore.js";

test("plain vegetable and fruit names are found, in English, Hinglish, Hindi and Gujarati", () => {
  for (const n of ["Tomato", "Fresh Tomatoes 1 kg", "Potato", "Aloo 5kg", "pyaz", "Green chilli", "Banana (kela)", "टमाटर", "प्याज़ 1 किलो", "प्याज", "ताज़ी सब्ज़ी", "ટામેટા", "ડુંગળી", "કેળા", "Mango"]) assert.equal(looksLikeVeg(n), true, n);
});

test("made, packed or look-alike products are not taken for vegetables", () => {
  for (const n of ["Potato chips", "Tomato ketchup", "Mango pickle", "Orange kurti", "Apple iPhone case", "Lemon yellow saree", "Onion masala", "Banana shake", "Aloo bhujia namkeen", "Aloo Samosa", "Aloo tikki burger", "Aloo paratha", "आलू समोसा", "આલુ સમોસા", "Aloo puri thali", "Samosa", "Beans bag", "", null, undefined, 42]) assert.equal(looksLikeVeg(n), false, String(n));
});

test("owner's type wins; a vegetable shop covers products with no type, Grocery or Other", () => {
  assert.equal(notifyCategory({ category: "fashion", name: "Tomato" }), "fashion");
  assert.equal(notifyCategory({ category: "food", name: "Potato" }, true), "food");
  assert.equal(notifyCategory({ category: "vegetables", name: "x" }), "vegetables");
  assert.equal(notifyCategory({ category: "", name: "Anything" }, true), "vegetables");
  assert.equal(notifyCategory({ category: "grocery", name: "Rice" }, true), "vegetables");
  assert.equal(notifyCategory({ category: "grocery", name: "Rice" }, false), "grocery");
  assert.equal(notifyCategory({ category: null, name: "Tomato" }), "vegetables");
  assert.equal(notifyCategory({ category: null, name: "Phone case" }), null);
});

const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString();
const shop = (name, lat, extra = {}, deals = []) => ({ name, slug: name.toLowerCase(), lat, lng: 72.6, hours: null, deals, ...extra });
const deal = (name, category = null) => ({ id: name, name, category, percent: 10, newPrice: 10, endsAt: inDays(1) });

test("morning slot finds untyped vegetable names and vegetable shops, but not other untyped products", () => {
  const at = { lat: 23.0, lng: 72.6 };
  const shops = [
    shop("Typed", 23.002, {}, [deal("Cabbage", "vegetables")]),
    shop("Named", 23.004, {}, [deal("Tomato")]),
    shop("Switched", 23.006, { veg: true }, [deal("Fresh stuff")]),
    shop("Phones", 23.001, {}, [deal("Phone case")]),
  ];
  const pick = pickForSlot({ shops, at, category: "vegetables", seed: "s" });
  assert.ok(pick);
  assert.equal(pick.shopsNear, 3); // Phones is not counted
  for (const only of ["Typed", "Named", "Switched"]) {
    const one = pickForSlot({ shops: shops.filter((s) => s.name === only), at, category: "vegetables", seed: "s" });
    assert.equal(one?.shop.name, only);
  }
  assert.equal(pickForSlot({ shops: [shops[3]], at, category: "vegetables", seed: "s" }), null);
  // a vegetable by name is not offered as food
  assert.equal(pickForSlot({ shops: [shops[1]], at, category: "food", seed: "s" }), null);
});
