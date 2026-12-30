import assert from "node:assert/strict";
import test from "node:test";
import { adHref, adsFor, adStatus, cleanAd, cleanLink, ctr, daysBetween, publicAd } from "../lib/adsCore.js";
import { NB } from "../lib/nearbyLang.js";

const good = () => ({
  title: "Diwali sale",
  advertiser: "Sharma Sweets",
  image: "https://img.example/ads/a.webp",
  target: { kind: "shop", value: "sharma-sweets" },
  startsOn: "2026-11-01",
  endsOn: "2026-11-30",
});

test("a good campaign is accepted and tidied", () => {
  const r = cleanAd({ ...good(), title: "  Diwali   sale ", price: "₹5,000", paid: true });
  assert.equal(r.error, undefined);
  assert.equal(r.data.title, "Diwali sale");
  assert.equal(r.data.price, 5000);
  assert.equal(r.data.paid, true);
  assert.equal(r.data.paused, false);
  assert.equal(r.data.area, null);
});

test("what is required", () => {
  for (const [patch, word] of [
    [{ title: " " }, "name"],
    [{ advertiser: "" }, "advertiser"],
    [{ image: "" }, "banner picture"],
    [{ target: { kind: "x", value: "y" } }, "where a tap"],
    [{ startsOn: "2026-02-30" }, "real dates"],
    [{ endsOn: "nope" }, "real dates"],
    [{ endsOn: "2026-10-31" }, "before"],
    [{ startsOn: "2026-01-01", endsOn: "2027-12-31" }, "at most"],
  ]) {
    const r = cleanAd({ ...good(), ...patch });
    assert.ok(r.error && r.error.toLowerCase().includes(word.toLowerCase()), `${JSON.stringify(patch)} → ${r.error}`);
  }
  assert.ok(cleanAd(null).error);
});

test("only our own uploaded pictures are accepted", () => {
  const isImage = (u) => u.startsWith("https://img.example/ads/");
  assert.equal(cleanAd(good(), { isImage }).error, undefined);
  assert.ok(cleanAd({ ...good(), image: "https://evil.example/x.png" }, { isImage }).error);
  assert.ok(cleanAd({ ...good(), imageHi: "https://evil.example/x.png" }, { isImage }).error);
  assert.equal(cleanAd({ ...good(), imageHi: "https://img.example/ads/h.webp" }, { isImage }).data.imageHi, "https://img.example/ads/h.webp");
});

test("tap targets: shop, phone, WhatsApp, website", () => {
  assert.equal(cleanAd({ ...good(), target: { kind: "shop", value: "Bad Slug!" } }).error?.includes("address name"), true);
  assert.equal(cleanAd({ ...good(), target: { kind: "shop", value: "Sharma-Sweets" } }).data.target.value, "sharma-sweets");
  const call = cleanAd({ ...good(), target: { kind: "call", value: "98765 43210" } }).data.target;
  assert.deepEqual(call, { kind: "call", value: "+91 98765 43210" });
  assert.equal(adHref(call).href, "tel:+919876543210");
  const wa = cleanAd({ ...good(), target: { kind: "whatsapp", value: "9876543210", text: " Hi  there " } }).data.target;
  assert.equal(wa.text, "Hi there");
  assert.equal(adHref(wa).href, "https://wa.me/919876543210?text=Hi%20there");
  assert.equal(adHref(wa).newTab, true);
  assert.ok(cleanAd({ ...good(), target: { kind: "call", value: "abc" } }).error);
  const link = cleanAd({ ...good(), target: { kind: "link", value: "https://example.com/offer?a=1" } }).data.target;
  assert.deepEqual(adHref(link), { href: "https://example.com/offer?a=1", newTab: true });
  assert.deepEqual(adHref({ kind: "shop", value: "a-b" }), { href: "/nearby/shop/a-b", newTab: false });
});

test("links must be safe https addresses", () => {
  for (const bad of ["http://example.com", "javascript:alert(1)", "https://user:pw@example.com", "https://localhost", "example.com", "https://exa mple.com", "https://" + "a".repeat(300) + ".com", "", null, 5, "data:text/html,hi"]) {
    assert.equal(cleanLink(bad), null, String(bad));
  }
  assert.equal(cleanLink(" https://example.com/x "), "https://example.com/x");
  assert.equal(adHref({ kind: "link", value: "javascript:alert(1)" }), null);
  assert.equal(adHref({ kind: "shop", value: "../x" }), null);
  assert.equal(adHref(null), null);
});

test("an area needs all three numbers in range, or none", () => {
  assert.equal(cleanAd({ ...good(), area: { lat: "", lng: "", km: "" } }).data.area, null);
  assert.deepEqual(cleanAd({ ...good(), area: { lat: "23.0225", lng: "72.5714", km: "5" } }).data.area, { lat: 23.0225, lng: 72.5714, km: 5 });
  for (const area of [{ lat: "23", lng: "", km: "5" }, { lat: "91", lng: "72", km: "5" }, { lat: "23", lng: "181", km: "5" }, { lat: "23", lng: "72", km: "0" }, { lat: "23", lng: "72", km: "201" }, { lat: "x", lng: "72", km: "5" }]) {
    assert.ok(cleanAd({ ...good(), area }).error, JSON.stringify(area));
  }
});

test("price is optional, a number, and bounded", () => {
  assert.equal(cleanAd({ ...good(), price: "" }).data.price, null);
  assert.equal(cleanAd({ ...good(), price: "  " }).data.price, null);
  assert.equal(cleanAd({ ...good(), price: 0 }).data.price, 0);
  for (const price of ["-1", "abc", "99999999999", "Infinity"]) assert.ok(cleanAd({ ...good(), price }).error, String(price));
});

test("status by day", () => {
  const a = { startsOn: "2026-11-10", endsOn: "2026-11-12", paused: false };
  assert.equal(adStatus(a, "2026-11-09"), "scheduled");
  assert.equal(adStatus(a, "2026-11-10"), "live");
  assert.equal(adStatus(a, "2026-11-12"), "live");
  assert.equal(adStatus(a, "2026-11-13"), "ended");
  assert.equal(adStatus({ ...a, paused: true }, "2026-11-11"), "paused");
  assert.equal(daysBetween("2026-11-10", "2026-11-12"), 2);
});

const pub = (over = {}) => ({ id: "a".repeat(24), img: { en: "x", hi: "x", gu: "x" }, alt: "A", href: "/nearby", newTab: false, startsOn: "2026-11-01", endsOn: "2026-11-30", area: null, order: 0, ...over });

test("the app shows only what runs today, at most three, in order", () => {
  const today = "2026-11-15";
  const ads = [pub({ id: "1", order: 3 }), pub({ id: "2", order: 1 }), pub({ id: "3", endsOn: "2026-11-14" }), pub({ id: "4", startsOn: "2026-11-16" }), pub({ id: "5", order: 2 }), pub({ id: "6", order: 4 })];
  assert.deepEqual(adsFor(ads, { today }).map((a) => a.id), ["2", "5", "1"]);
  assert.deepEqual(adsFor([], { today }), []);
  assert.deepEqual(adsFor(null, { today }), []);
});

test("an area ad needs the phone's position to be inside the circle", () => {
  const bopal = { lat: 23.0338, lng: 72.4646 };
  const ad = pub({ id: "x", area: { ...bopal, km: 5 } });
  const today = "2026-11-15";
  assert.equal(adsFor([ad], { today }).length, 0, "no position, no area ad");
  assert.equal(adsFor([ad], { today, loc: { lat: 23.04, lng: 72.47 } }).length, 1, "near Bopal");
  assert.equal(adsFor([ad], { today, loc: { lat: 23.1, lng: 72.6 } }).length, 0, "Chandkheda is far");
  assert.equal(adsFor([ad, pub({ id: "y" })], { today }).map((a) => a.id).join(), "y", "a plain ad still shows without a position");
});

test("the app never receives the price or payment", () => {
  const p = publicAd({ _id: "a".repeat(24), advertiser: "Sharma", image: "https://i/x.webp", imageHi: "https://i/h.webp", target: { kind: "shop", value: "s-s" }, startsOn: "2026-11-01", endsOn: "2026-11-02", price: 5000, paid: true, title: "secret", createdBy: "admin@x" });
  assert.deepEqual(Object.keys(p).sort(), ["alt", "area", "endsOn", "href", "id", "img", "kind", "newTab", "order", "startsOn"]);
  assert.equal(p.img.gu, "https://i/x.webp", "a language without its own picture uses the English one");
  assert.equal(p.img.hi, "https://i/h.webp");
  assert.equal(publicAd({ _id: "a", advertiser: "x", image: "", target: { kind: "shop", value: "a" } }), null);
  assert.equal(publicAd({ _id: "a", advertiser: "x", image: "i", target: { kind: "link", value: "http://no" } }), null);
});

test("tap rate", () => {
  assert.equal(ctr(0, 0), 0);
  assert.equal(ctr(200, 5), 2.5);
});

test("the banner's words exist in all three languages", () => {
  for (const l of ["en", "hi", "gu"]) for (const k of ["adTag", "adRegion", "adDot", "adPause", "adPlay", "adCtaShop", "adCtaCall", "adCtaChat", "adCtaLink"]) assert.ok(NB[l][k], `${l}.${k}`);
});

test("banners shops paid for get the places first; the admin's own fill what is left, in the admin's order", () => {
  const today = "2026-12-30";
  const ad = (id, order, first) => ({ id, order, startsOn: today, endsOn: today, area: null, ...(first ? { first } : {}) });
  const ids = (list, now) => adsFor(list, { today, now }).map((a) => a.id);
  const own = [ad("o1", 0), ad("o2", 1), ad("o3", 2)];
  assert.deepEqual(ids(own), ["o1", "o2", "o3"]);
  assert.deepEqual(ids([...own, ad("p1", 9, true)]), ["o1", "o2", "p1"]); // shown in the admin's order: theirs still leads
  assert.deepEqual(ids([...own, ad("p1", 7, true), ad("p2", 8, true), ad("p3", 9, true)]), ["p1", "p2", "p3"]);
  const many = [...own, ...[1, 2, 3, 4].map((n) => ad(`p${n}`, 10 + n, true))];
  for (let turn = 0; turn < 8; turn++) assert.equal(ids(many, turn * 300_000).filter((id) => id.startsWith("p")).length, 3); // paid ones take turns among themselves
  assert.equal(new Set([0, 1, 2, 3].flatMap((turn) => ids(many, turn * 300_000))).size, 4);
});
