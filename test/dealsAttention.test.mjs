import assert from "node:assert/strict";
import test from "node:test";
import { areaKey, countFlags, flagsFor, pinOutliers, worstLevel } from "../lib/dealsAttentionCore.js";

const now = new Date("2026-12-28T06:00:00Z");
const today = "2026-12-28";
const day = (n) => new Date(now.getTime() + n * 86400000);
const base = { id: "a", status: "active", dealsLimit: 5, dealsPhoto: "p.jpg", publicPhone: "+91 98765 43210", loc: { lat: 23.03, lng: 72.52 }, liveCount: 3, access: { exists: true, on: true, setAt: day(-30), lastSeenAt: day(-1) }, trouble: false };

test("a healthy vendor has no flags", () => {
  assert.deepEqual(flagsFor(base, { now, today }), []);
});

test("each problem is named", () => {
  const f = (patch, ctx = {}) => flagsFor({ ...base, ...patch }, { now, today, ...ctx });
  assert.ok(f({ status: "trial", trialEndsAt: day(-1) }).includes("ended"));
  assert.ok(f({ status: "active", paidUntil: day(-1) }).includes("ended"));
  assert.ok(f({ status: "trial", trialEndsAt: day(3) }).includes("ending"));
  assert.ok(!f({ status: "trial", trialEndsAt: day(12) }).includes("ending"));
  assert.ok(f({ trouble: true }).includes("trouble"));
  assert.ok(f({ dealsFee: 1500, dealsDue: "2026-12-20" }).includes("late"));
  assert.ok(!f({ dealsFee: 1500, dealsDue: "2027-01-05" }).includes("late"));
  assert.ok(f({ loc: null }).includes("no_location"));
  assert.ok(f({ liveCount: 0 }).includes("no_products"));
  assert.ok(f({ dealsPhoto: "" }).includes("no_photo"));
  assert.ok(f({ publicPhone: "" }).includes("no_phone"));
  assert.ok(f({ access: { exists: true, on: false } }).includes("link_off"));
  assert.ok(f({}, { off: new Set(["a"]) }).includes("pin_off"));
});

test("a vendor who never opened the page gets 2 days, one who did gets 7", () => {
  const f = (access) => flagsFor({ ...base, access }, { now, today });
  assert.ok(!f({ exists: true, on: true, setAt: day(-1) }).includes("not_opened"));
  assert.ok(f({ exists: true, on: true, setAt: day(-3) }).includes("not_opened"));
  assert.ok(!f({ exists: true, on: true, setAt: day(-30), lastSeenAt: day(-6) }).includes("not_opened"));
  assert.ok(f({ exists: true, on: true, setAt: day(-30), lastSeenAt: day(-8) }).includes("not_opened"));
});

test("a plan that ended is not also called 'no products' or 'ending'", () => {
  const f = flagsFor({ ...base, status: "trial", trialEndsAt: day(-1), liveCount: 0 }, { now, today });
  assert.ok(f.includes("ended") && !f.includes("no_products") && !f.includes("ending"));
});

test("flags come most serious first, and counts add up", () => {
  const f = flagsFor({ ...base, publicPhone: "", loc: null, dealsPhoto: "" }, { now, today });
  assert.equal(f[0], "no_location");
  assert.equal(worstLevel(f), 1);
  assert.equal(worstLevel([]), 9);
  assert.deepEqual(countFlags([{ flags: ["no_photo", "no_phone"] }, { flags: ["no_photo"] }, { flags: [] }]), { no_photo: 2, no_phone: 1 });
});

test("area names are compared without commas, capitals or spacing", () => {
  assert.equal(areaKey("Satellite,  Ahmedabad"), areaKey("satellite ahmedabad"));
});

test("a pin 3 km from three or more shops with the same area is flagged; a tight building is not", () => {
  const at = (id, lat, lng, area = "Satellite, Ahmedabad") => ({ id, area, loc: { lat, lng } });
  const building = Array.from({ length: 30 }, (_, i) => at(`b${i}`, 23.03, 72.52));
  assert.equal(pinOutliers(building).size, 0);
  const withOdd = [...building.slice(0, 5), at("odd", 23.06, 72.52)]; // about 3.3 km north
  assert.deepEqual([...pinOutliers(withOdd)], ["odd"]);
  assert.equal(pinOutliers([at("x", 23.03, 72.52), at("y", 23.03, 72.52), at("z", 23.09, 72.52)]).size, 0); // too few to say who is wrong
  assert.equal(pinOutliers([...building.slice(0, 5), at("other", 23.06, 72.52, "Maninagar, Ahmedabad")]).size, 0); // a different area is not compared
});
