// The admin's lists with very many shops: the numbers are over all shops, the page holds only some of them, and nobody is on two pages or on none.
import assert from "node:assert/strict";
import test from "node:test";
import { readView, shopsView } from "../lib/adminShopsCore.js";
import { ATTENTION_PAGE, attentionView, pickRows, pinOutliers } from "../lib/dealsAttentionCore.js";
import { adder, summarize } from "../lib/dealsBillingCore.js";
import { distanceKm } from "../lib/dealsCore.js";
import { overdueRows } from "../lib/dealsOverdueCore.js";
import { boostOrder, SCREENS, searchRows } from "../lib/shopSearchCore.js";

const now = new Date("2026-12-29T06:00:00Z");
const day = (n) => new Date(now.getTime() + n * 864e5);
const shop = (id, x = {}) => ({ id, name: `Shop ${id}`, slug: `shop-${id}`, ownerId: "", status: "active", trialEndsAt: null, paidUntil: null, totalPrice: 100, contactName: "", phone: "", phone2: "", deleteBy: null, ...x });
const view = (sp = {}, rows = [], more = {}) => shopsView({ rows, view: readView(sp), now, ...more });

test("a shop without an end date is a paying shop, not one with payment due (every lari vendor)", () => {
  const v = view({}, [shop("1"), shop("2", { paidUntil: day(-1) }), shop("3", { status: "trial" }), shop("4", { status: "trial", trialEndsAt: day(-1) }), shop("5", { status: "paused" }), shop("6", { status: undefined })]);
  assert.deepEqual(v.counts, { all: 6, paid: 1, trial: 1, due: 3, paused: 1 });
  assert.equal(v.revenue, 100, "only shops that pay now");
  assert.deepEqual(v.lists.due, { count: 3, first: [{ id: "2", name: "Shop 2" }, { id: "4", name: "Shop 4" }, { id: "6", name: "Shop 6" }] });
});

test("the counts are over all shops whatever is searched; the box names six and counts the rest", () => {
  const rows = Array.from({ length: 30 }, (_, i) => shop(String(i), { deleteBy: i < 8 ? "2027-01-01" : null }));
  const v = view({ q: "shop 2", status: "paid" }, rows, { bursts: { 1: 2, gone: 5 }, spikes: { 3: {}, gone: {} } });
  assert.equal(v.counts.all, 30);
  assert.equal(v.total, 11);
  assert.deepEqual([v.lists.delete.count, v.lists.delete.first.length], [8, 6]);
  assert.deepEqual([v.lists.burst.count, v.lists.spike.count], [1, 1], "a deleted shop is not counted");
});

test("search: name, link, owner, contact in any case; a phone from 4 digits on, however it is written", () => {
  const rows = [shop("1", { phone: "+91 98765 43210", ownerId: "u" }), shop("2", { phone2: "079-2658 1234", contactName: "Meena" })];
  const owners = new Map([["u", { name: "Ravi Patel", email: "Ravi@Gmail.com" }]]);
  const ids = (q) => view({ q }, rows, { owners }).ids;
  assert.deepEqual(ids("9876543210"), ["1"]);
  assert.deepEqual(ids("+919876543210"), ["1"]);
  assert.deepEqual(ids("98765 43210"), ["1"]);
  assert.deepEqual(ids("2658-1234"), ["2"]);
  assert.deepEqual(ids("987"), [], "three digits are not enough");
  assert.deepEqual(ids("GMAIL.com"), ["1"]);
  assert.deepEqual(ids("meena"), ["2"]);
});

test("page, size and order from the address bar: anything odd falls back", () => {
  assert.deepEqual(readView({ page: "abc", per: "7", sort: "constructor", status: "x" }), { q: "", status: "all", sort: "new", pageSize: 10, page: 1 });
  const rows = Array.from({ length: 23 }, (_, i) => shop(String(i).padStart(2, "0"), { totalPrice: i % 3 }));
  assert.equal(view({ page: "999" }, rows).page, 3);
  assert.equal(view({ page: "-2" }, rows).page, 1);
  for (const sort of ["new", "name", "price", "activity"]) {
    const all = [1, 2, 3].flatMap((page) => view({ sort, page: String(page) }, rows, { activity: { "05": { ratings: 9 } } }).ids);
    assert.equal(new Set(all).size, 23, `${sort}: every shop on exactly one page`);
    if (sort === "price") assert.deepEqual(all.slice(0, 7), ["02", "05", "08", "11", "14", "17", "20"], "equal prices stay newest first");
    if (sort === "activity") assert.equal(all[0], "05");
  }
});

test("far pins: the quick way finds the same shops as looking at the others one by one", () => {
  const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  let r = 7;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  let flagged = 0;
  for (let n = 1; n < 40; n++) {
    const list = Array.from({ length: n }, (_, i) => ({ id: String(i), area: i % 2 ? "Satellite, Ahmedabad" : "satellite ahmedabad", loc: { lat: 23 + Math.round(rnd() * (rnd() < 0.2 ? 60 : 4)) / 1000, lng: 72.5 + Math.round(rnd() * 4) / 1000 } }));
    const slow = new Set(list.length < 4 ? [] : list.filter((s) => { const o = list.filter((x) => x !== s); return distanceKm({ lat: median(o.map((x) => x.loc.lat)), lng: median(o.map((x) => x.loc.lng)) }, s.loc) > 1.5; }).map((s) => s.id));
    assert.deepEqual(pinOutliers(list), slow, `${n} shops`);
    flagged += slow.size;
  }
  assert.ok(flagged > 20);
});

test("needs attention: few shops go to the browser whole, many come page by page with the numbers over all", () => {
  const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i), name: `Shop ${i}`, area: i % 2 ? "Satellite" : "", flags: i % 10 ? ["no_photo"] : [] }));
  const few = attentionView({ rows: rows(50), counts: { no_photo: 45 }, total: 50 });
  assert.deepEqual([few.whole, few.rows.length, few.any], [true, 45, 45]);
  const all = { rows: rows(1000), counts: { no_photo: 900 }, total: 1000 };
  const first = attentionView(all);
  assert.deepEqual([first.whole, first.rows.length, first.any, first.found, first.pages], [false, ATTENTION_PAGE, 900, 900, 9]);
  const seen = Array.from({ length: 9 }, (_, i) => attentionView(all, { page: i + 1 }).rows).flat();
  assert.deepEqual(seen, pickRows(all.rows, {}));
  const word = attentionView(all, { q: "shop 99 sat", only: "no_photo", page: "77" });
  assert.deepEqual([word.found, word.page, word.any, word.whole], [1, 1, 900, false], "the name and the area are searched together");
});

test("overdue: shops late by the same days and with the same name still have one fixed order", () => {
  const s = (id) => ({ _id: id, name: "Raj", dealsFee: 99, dealsDue: "2026-12-01" });
  assert.deepEqual(overdueRows([s("c"), s("a"), s("b")], "2026-12-29").map((r) => r.shopId), ["a", "b", "c"]);
});

test("billing: adding listings one at a time gives what a whole list gives", () => {
  const l = [
    { _id: "1", shopId: "s", price: 2, from: "2026-12-01", to: "2026-12-05" },
    { _id: "2", dealId: "1", shopId: "s", price: 3, from: "2026-12-06", to: "2026-12-07" },
    { _id: "3", shopId: "t", price: 2, from: "2026-11-01", to: "2026-11-05" },
  ];
  const a = adder("2026-12-01", "2026-12-31");
  for (const x of l) a.add(x);
  assert.deepEqual(a.sums(), summarize(l, "2026-12-01", "2026-12-31"));
  assert.deepEqual([...a.sums()], [["s", { products: 1, days: 7, paise: 1600, parts: [{ price: 3, days: 2 }, { price: 2, days: 5 }] }]]);
});

test("shop search boxes: name and area are one text; Boost also looks at the link name and lists switched-on shops first", () => {
  const rows = [{ name: "Raj Sharma", slug: "raj-1", area: "Satellite, Ahmedabad" }, { name: "Zed", slug: "z", area: "" }];
  assert.deepEqual(searchRows("building", rows, " sharma SAT ").map((r) => r.slug), ["raj-1"]);
  assert.equal(searchRows("building", rows, "raj-1").length, 0);
  assert.equal(searchRows("boost", rows, "raj-1").length, 1);
  assert.equal(searchRows("share", rows, "").length, 2);
  assert.deepEqual([{ name: "apna", boostOn: false }, { name: "Zed", boostOn: true }, { name: "Beta" }].sort(boostOrder).map((r) => r.name), ["Zed", "apna", "Beta"]);
  assert.equal(SCREENS.boost.perm, "deals_billing");
  for (const k of ["share", "ads", "building", "pin"]) assert.equal(SCREENS[k].perm, "deals");
});

test("shops that stopped long ago or have not paid for long: one list, what must go first on top, the late ones counted", () => {
  const rows = [shop("1", { unpaidSince: "2026-09-01" }), shop("2", { deleteBy: day(9).toISOString() }), shop("3"), shop("4", { deleteBy: day(-3).toISOString() })];
  const v = view({ status: "closed" }, rows);
  assert.deepEqual(v.ids, ["4", "2", "1"]);
  assert.deepEqual([v.lists.delete.count, v.lists.delete.late, v.lists.unpaid.count], [2, 1, 1]);
  assert.equal(v.counts.all, 4);
});
