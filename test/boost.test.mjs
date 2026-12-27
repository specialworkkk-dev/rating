import assert from "node:assert/strict";
import { test } from "node:test";
import { adsFor, featuredFor } from "../lib/adsCore.js";
import { bucketKey } from "../lib/photoKey.js";
import { addDays, areasOverlap, boostState, capKey, cleanBoostConfig, DEFAULT_CONFIG, endDay, fullConfig, hasRoom, holdsPlace, offersFor, planBoost, priceFor, priceKey } from "../lib/boostCore.js";

const TODAY = "2026-12-27";
const base = () => cleanBoostConfig({ ...DEFAULT_CONFIG, prices: { [priceKey("featured", "near", 7)]: 199, [priceKey("featured", "near", 1)]: 49, [priceKey("featured", "city", 30)]: 999, [priceKey("banner", "near", 7)]: 299 } }).data;

test("the default settings offer nothing until the admin sets prices", () => {
  const cfg = fullConfig(undefined);
  assert.deepEqual(offersFor(cfg, "featured"), []);
  assert.deepEqual(offersFor(cfg, "banner"), []);
  assert.equal(cfg.approval, true);
  assert.equal(cfg.areas.length, 3);
  assert.deepEqual(cfg.durations, [1, 7, 30]);
});

test("offersFor lists only areas that have a price, with their prices by length", () => {
  const cfg = base();
  assert.deepEqual(offersFor(cfg, "featured"), [
    { id: "near", label: "Around my shop (2 km)", km: 2, prices: { 1: 49, 7: 199 } },
    { id: "city", label: "Whole city", km: null, prices: { 30: 999 } },
  ]);
  assert.equal(offersFor(cfg, "banner").length, 1);
  cfg.types.banner = false;
  assert.deepEqual(offersFor(cfg, "banner"), []);
});

test("config checks: prices, areas, lengths, caps and limits", () => {
  const ok = (o) => cleanBoostConfig({ ...DEFAULT_CONFIG, ...o });
  assert.ok(ok({ areas: [] }).error);
  assert.ok(ok({ areas: [{ id: "a", label: "", km: 2 }] }).error);
  assert.ok(ok({ areas: [{ id: "a", label: "x", km: 0 }] }).error);
  assert.ok(ok({ areas: [{ id: "a", label: "x", km: 201 }] }).error);
  assert.equal(ok({ areas: [{ id: "a", label: "x", km: "" }] }).data.areas[0].km, null);
  assert.ok(ok({ durations: [] }).error);
  assert.ok(ok({ durations: [0] }).error);
  assert.ok(ok({ durations: [91] }).error);
  assert.deepEqual(ok({ durations: ["30", 7, 7, 1] }).data.durations, [1, 7, 30]);
  assert.ok(ok({ prices: { [priceKey("featured", "near", 7)]: -1 } }).error);
  assert.ok(ok({ prices: { [priceKey("featured", "near", 7)]: 1.5 } }).error);
  assert.ok(ok({ prices: { [priceKey("featured", "near", 7)]: "abc" } }).error);
  assert.equal(ok({ prices: { [priceKey("featured", "near", 7)]: "0" } }).data.prices["featured|near|7"], 0);
  assert.equal(ok({ prices: { [priceKey("featured", "near", 7)]: "" } }).data.prices["featured|near|7"], undefined);
  assert.equal(ok({ prices: { "featured|gone|7": 5, "featured|near|8": 5 } }).data.prices["featured|gone|7"], undefined); // unknown area / length dropped
  assert.ok(ok({ caps: { [capKey("featured", "near")]: 0 } }).error);
  assert.equal(ok({ caps: { [capKey("featured", "near")]: "" } }).data.caps["featured|near"], undefined);
  assert.ok(ok({ maxAheadDays: 91 }).error);
  assert.ok(ok({ phone: "abc" }).error);
  assert.equal(ok({ phone: "98765 43210" }).data.phone, "+91 98765 43210");
  assert.equal(ok({ terms: "x".repeat(2000) }).data.terms.length, 1500);
  assert.equal(ok({ areas: Array.from({ length: 9 }, (_, i) => ({ id: `a${i}`, label: "x", km: 1 })) }).error, "At most 8 areas");
  assert.equal(ok({}).data.approval, true);
  assert.equal(ok({ approval: false }).data.approval, false);
});

test("duplicate or bad area ids get fresh ones, so prices never cross areas", () => {
  const r = cleanBoostConfig({ ...DEFAULT_CONFIG, areas: [{ id: "x", label: "A", km: 1 }, { id: "x", label: "B", km: 2 }, { label: "C", km: 3 }, { id: "Bad Id!", label: "D", km: 4 }] });
  const ids = r.data.areas.map((a) => a.id);
  assert.equal(new Set(ids).size, 4);
});

test("priceFor: discount rounds to rupees, a free boost costs nothing", () => {
  assert.equal(priceFor(199), 199);
  assert.equal(priceFor(199, { discountPct: 10 }), 179);
  assert.equal(priceFor(199, { discountPct: 100 }), 0);
  assert.equal(priceFor(199, { discountPct: 150 }), 0);
  assert.equal(priceFor(199, { discountPct: -5 }), 199);
  assert.equal(priceFor(199, { useFree: true }), 0);
});

test("planBoost works out the price and last day, and refuses what isn't offered", () => {
  const cfg = base();
  const ok = planBoost({ cfg, type: "featured", areaId: "near", days: 7, startsOn: "2026-12-28", today: TODAY, shop: { discountPct: 20 } });
  assert.equal(ok.data.listPrice, 199);
  assert.equal(ok.data.price, 159);
  assert.equal(ok.data.endsOn, "2027-01-03");
  assert.equal(ok.data.areaKm, 2);
  assert.equal(ok.data.usedFree, false);
  assert.equal(planBoost({ cfg, type: "featured", areaId: "near", days: 30, startsOn: TODAY, today: TODAY }).code, "price"); // no price for that length
  assert.equal(planBoost({ cfg, type: "featured", areaId: "zzz", days: 7, startsOn: TODAY, today: TODAY }).code, "price");
  assert.equal(planBoost({ cfg, type: "other", areaId: "near", days: 7, startsOn: TODAY, today: TODAY }).code, "type");
  assert.equal(planBoost({ cfg, type: "featured", areaId: "near", days: 7, startsOn: "2026-12-26", today: TODAY }).code, "dates");
  assert.equal(planBoost({ cfg, type: "featured", areaId: "near", days: 7, startsOn: "2027-02-01", today: TODAY }).code, "dates"); // beyond 30 days ahead
  assert.equal(planBoost({ cfg, type: "featured", areaId: "near", days: 7, startsOn: "nope", today: TODAY }).code, "dates");
  assert.equal(planBoost({ cfg, type: "featured", areaId: "near", days: 7, startsOn: "2026-02-30", today: TODAY }).code, "dates");
  assert.equal(planBoost({ cfg, type: "featured", areaId: "near", days: "7", startsOn: TODAY, today: TODAY }).data.days, 7);
  assert.equal(planBoost({ cfg, type: "featured", areaId: "near", days: 7, startsOn: TODAY, today: TODAY, useFree: true }).code, "free"); // none to use
  const f = planBoost({ cfg, type: "featured", areaId: "near", days: 7, startsOn: TODAY, today: TODAY, useFree: true, shop: { free: 1, discountPct: 50 } });
  assert.equal(f.data.price, 0);
  assert.equal(f.data.usedFree, true);
  assert.equal(f.data.discountPct, 0);
  cfg.types.featured = false;
  assert.equal(planBoost({ cfg, type: "featured", areaId: "near", days: 7, startsOn: TODAY, today: TODAY }).code, "type");
});

test("a one-day booking starts and ends on the same day", () => {
  assert.equal(endDay("2026-12-31", 1), "2026-12-31");
  assert.equal(endDay("2026-12-31", 2), "2027-01-01");
  assert.equal(addDays("2026-02-28", 1), "2026-03-01");
});

test("booking state follows the dates; unpaid bookings lapse", () => {
  const b = (status, s, e) => ({ status, startsOn: s, endsOn: e });
  assert.equal(boostState(b("paid", "2026-12-28", "2026-12-30"), TODAY), "scheduled");
  assert.equal(boostState(b("paid", "2026-12-27", "2026-12-27"), TODAY), "live");
  assert.equal(boostState(b("paid", "2026-12-20", "2026-12-26"), TODAY), "ended");
  assert.equal(boostState(b("requested", "2026-12-20", "2026-12-26"), TODAY), "lapsed");
  assert.equal(boostState(b("approved", "2026-12-20", "2026-12-26"), TODAY), "lapsed");
  assert.equal(boostState(b("requested", "2026-12-28", "2026-12-30"), TODAY), "requested");
  assert.equal(boostState(b("rejected", "2026-12-20", "2026-12-26"), TODAY), "rejected");
  assert.equal(boostState(b("cancelled", "2026-12-28", "2026-12-30"), TODAY), "cancelled");
});

test("only paid, or approved-and-not-yet-started, bookings hold a place", () => {
  const b = (status, s, e) => ({ status, startsOn: s, endsOn: e });
  assert.equal(holdsPlace(b("requested", "2026-12-28", "2026-12-30"), TODAY), false);
  assert.equal(holdsPlace(b("approved", "2026-12-28", "2026-12-30"), TODAY), true);
  assert.equal(holdsPlace(b("approved", "2026-12-27", "2026-12-30"), TODAY), true);
  assert.equal(holdsPlace(b("approved", "2026-12-20", "2026-12-30"), TODAY), false); // never paid, start day passed
  assert.equal(holdsPlace(b("paid", "2026-12-20", "2026-12-30"), TODAY), true);
  assert.equal(holdsPlace(b("paid", "2026-12-20", "2026-12-26"), TODAY), false);
  assert.equal(holdsPlace(b("rejected", "2026-12-28", "2026-12-30"), TODAY), false);
  assert.equal(holdsPlace(b("cancelled", "2026-12-28", "2026-12-30"), TODAY), false);
});

test("areas overlap when either is the whole app or the circles touch", () => {
  const a = { areaKm: 2, lat: 22.3, lng: 70.8 };
  assert.equal(areasOverlap(a, { areaKm: null }), true);
  assert.equal(areasOverlap({ areaKm: null }, a), true);
  assert.equal(areasOverlap(a, { areaKm: 2, lat: 22.31, lng: 70.8 }), true); // ~1 km apart
  assert.equal(areasOverlap(a, { areaKm: 2, lat: 22.5, lng: 70.8 }), false); // ~22 km apart
  assert.equal(areasOverlap(a, { areaKm: 2 }), true); // no place known: the safe side
});

test("hasRoom: counts overlapping same-type bookings per day against the cap", () => {
  const cand = { type: "featured", areaKm: null, startsOn: "2026-12-28", endsOn: "2026-12-30" };
  const ex = (s, e, type = "featured") => ({ type, areaKm: null, startsOn: s, endsOn: e });
  assert.deepEqual(hasRoom(cand, [], 1), { ok: true });
  assert.deepEqual(hasRoom(cand, [ex("2026-12-20", "2026-12-27")], 1), { ok: true }); // ended before
  assert.deepEqual(hasRoom(cand, [ex("2026-12-31", "2027-01-05")], 1), { ok: true }); // starts after
  assert.deepEqual(hasRoom(cand, [ex("2026-12-30", "2027-01-05")], 1), { ok: false, fullOn: "2026-12-30" });
  assert.deepEqual(hasRoom(cand, [ex("2026-12-20", "2026-12-28")], 1), { ok: false, fullOn: "2026-12-28" });
  assert.deepEqual(hasRoom(cand, [ex("2026-12-28", "2026-12-30", "banner")], 1), { ok: true }); // another kind doesn't count
  assert.deepEqual(hasRoom(cand, [ex("2026-12-28", "2026-12-28"), ex("2026-12-30", "2026-12-30")], 2), { ok: true }); // never two at once
  assert.deepEqual(hasRoom(cand, [ex("2026-12-28", "2026-12-29"), ex("2026-12-29", "2026-12-30")], 2), { ok: false, fullOn: "2026-12-29" }); // two on the 29th: no room for a third
  assert.deepEqual(hasRoom(cand, [ex("2026-12-28", "2026-12-29"), ex("2026-12-29", "2026-12-30")], 3), { ok: true });
  assert.deepEqual(hasRoom(cand, [ex("2026-12-28", "2026-12-30"), ex("2026-12-29", "2026-12-30")], 2), { ok: false, fullOn: "2026-12-29" });
  assert.deepEqual(hasRoom(cand, [ex("2026-12-28", "2026-12-30")], null), { ok: true }); // no limit
  assert.deepEqual(hasRoom(cand, [ex("2026-12-28", "2026-12-30")], undefined), { ok: true });
  const far = { type: "featured", areaKm: 2, lat: 22.3, lng: 70.8, startsOn: "2026-12-28", endsOn: "2026-12-30" };
  assert.deepEqual(hasRoom(far, [{ ...far, lat: 23.5 }], 1), { ok: true }); // another city's circle doesn't compete
  assert.deepEqual(hasRoom(far, [{ ...far, lat: 22.305 }], 1), { ok: false, fullOn: "2026-12-28" });
});

test("featured boosts ride in the ads list but are never shown as banners", () => {
  const feat = { id: "a".repeat(24), feature: "sharma-sweets", startsOn: TODAY, endsOn: "2026-12-30", area: null, order: 0 };
  const areaFeat = { id: "b".repeat(24), feature: "near-shop", startsOn: TODAY, endsOn: "2026-12-30", area: { lat: 22.3, lng: 70.8, km: 2 }, order: 0 };
  const banner = { id: "c".repeat(24), img: { en: "x" }, startsOn: TODAY, endsOn: "2026-12-30", area: null, order: 1 };
  const all = [feat, areaFeat, banner];
  assert.deepEqual(adsFor(all, { today: TODAY }).map((a) => a.id), [banner.id]);
  assert.deepEqual(featuredFor(all, { today: TODAY }).map((f) => f.slug), ["sharma-sweets"]); // the area one needs a position
  assert.deepEqual(featuredFor(all, { today: TODAY, loc: { lat: 22.301, lng: 70.801 } }).map((f) => f.slug), ["sharma-sweets", "near-shop"]);
  assert.deepEqual(featuredFor(all, { today: TODAY, loc: { lat: 23.5, lng: 70.8 } }).map((f) => f.slug), ["sharma-sweets"]);
  assert.deepEqual(featuredFor(all, { today: "2026-12-31" }), []);
  assert.deepEqual(featuredFor([feat, { ...feat, id: "d".repeat(24) }], { today: TODAY }).length, 1); // one entry per shop
  assert.equal(featuredFor(Array.from({ length: 9 }, (_, i) => ({ ...feat, id: String(i).repeat(24), feature: `s${i}` })), { today: TODAY }).length, 5);
  assert.deepEqual(featuredFor(null), []);
});

// The nightly sweep decides what is "in use" by a picture's place in the bucket. Banner pictures live in ads/, and must be recognised
// (they were not, so the sweep treated every banner picture as unused).
test("bucketKey recognises every folder the nightly sweep looks in, including banner pictures", () => {
  const id = "a".repeat(24);
  for (const folder of ["offers", "deals", "shopfront", "ads"]) {
    assert.equal(bucketKey(`https://img.example.com/${folder}/${id}/1700000000-ab12cd34.jpg`), `${folder}/${id}/1700000000-ab12cd34.jpg`);
    assert.equal(bucketKey(`http://127.0.0.1:8099/bk/${folder}/${id}/x.png`), `${folder}/${id}/x.png`); // a prefix in the public address is fine
  }
  assert.equal(bucketKey("https://img.example.com/other/" + id + "/x.jpg"), null);
  assert.equal(bucketKey("https://img.example.com/ads/not-an-id/x.jpg"), null);
  assert.equal(bucketKey(null), null);
});

// In production Mongoose does not build indexes by itself; lib/ensureIndexes.js does it nightly. A model missing from its list never gets its
// indexes (a missing "delete after" rule means its rows are never removed). Every model file must be listed.
import { readdirSync, readFileSync } from "node:fs";
test("every model is listed in the nightly index builder", () => {
  const src = readFileSync(new URL("../lib/ensureIndexes.js", import.meta.url), "utf8");
  const missing = readdirSync(new URL("../models/", import.meta.url))
    .filter((f) => f.endsWith(".js"))
    .map((f) => f.replace(/\.js$/, ""))
    .filter((m) => !src.includes(`@/models/${m}"`) || !new RegExp(`const MODELS = \\[[^\\]]*\\b${m}\\b`).test(src));
  assert.deepEqual(missing, []);
});
