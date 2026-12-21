import assert from "node:assert/strict";
import test from "node:test";
import { cardDestination, cleanLinkCard, defaultLine, drawable, LINK_CARD_STYLES, plainLinkCard } from "../lib/linkCardCore.js";

const can = { offers: true, shop: false };
const ok = (o) => ({ on: true, target: "offers", style: "sunset", line: "", ...o });

test("a valid card is cleaned and saved", () => {
  const r = cleanLinkCard(ok({ line: "  Fresh   cakes <b>daily</b>  " }), can);
  assert.deepEqual(r.value, { on: true, target: "offers", style: "sunset", line: "Fresh cakes b daily /b" });
});

test("the words are capped at 60 and control characters are removed", () => {
  const r = cleanLinkCard(ok({ line: "a\u0000b\n" + "x".repeat(200) }), can);
  assert.ok(r.value.line.length <= 60);
  assert.ok(!/[\u0000-\u001f]/.test(r.value.line));
});

test("it only points at offers or the shop page, never the rating page", () => {
  for (const target of ["rating", "", null, undefined, 5, "offers/../x", "//evil.example"]) {
    assert.ok(cleanLinkCard(ok({ target }), can).error, String(target));
  }
});

test("unknown styles are refused (including names from Object.prototype)", () => {
  for (const style of ["neon", "", null, "constructor", "__proto__", "toString"]) assert.ok(cleanLinkCard(ok({ style }), can).error, String(style));
  for (const style of Object.keys(LINK_CARD_STYLES)) assert.ok(cleanLinkCard(ok({ style }), can).value);
});

test("a card can't be switched on for a page the shop doesn't have; switching off always works", () => {
  assert.ok(cleanLinkCard(ok({ target: "shop" }), can).error);
  assert.ok(cleanLinkCard(ok({ target: "offers" }), { offers: false, shop: false }).error);
  assert.equal(cleanLinkCard(ok({ target: "shop", on: false }), can).value.on, false);
});

test("only a real true switches it on; junk input is refused or off", () => {
  for (const on of ["true", 1, "yes", null, undefined]) assert.equal(cleanLinkCard(ok({ on }), can).value.on, false);
  assert.ok(cleanLinkCard(null, can).error);
  assert.ok(cleanLinkCard("x", can).error);
});

test("older shops with nothing stored get the off defaults", () => {
  assert.deepEqual(plainLinkCard(undefined), { on: false, target: "offers", style: "sunset", line: "" });
  assert.deepEqual(plainLinkCard({ on: "true", style: "bogus", target: "x", line: 5 }), { on: false, target: "offers", style: "sunset", line: "" });
});

test("a tap goes to the offers or shop page and is marked as coming from the card", () => {
  assert.equal(cardDestination("cafe", "offers"), "/r/cafe/offers?from=card");
  assert.equal(cardDestination("cafe", "shop"), "/r/cafe/shop?from=card");
  assert.equal(cardDestination("cafe", "anything"), "/r/cafe/offers?from=card");
  assert.ok(defaultLine("shop") && defaultLine("offers"));
});

test("text with Hindi or Gujarati letters is left off the picture, English and emoji stay", () => {
  assert.equal(drawable("Sharma Sweets & Café"), true);
  assert.equal(drawable("Open 24x7 🎉"), true);
  assert.equal(drawable("शर्मा स्वीट्स"), false);
  assert.equal(drawable("શર્મા"), false);
  assert.equal(drawable(""), false);
});

test("the Shop model stores every card field (a strict schema drops unknown ones silently)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../models/Shop.js", import.meta.url), "utf8");
  const block = src.slice(src.indexOf("linkCard:"), src.indexOf("status:"));
  for (const f of ["on:", "target:", "style:", "line:"]) assert.ok(block.includes(f), f);
});

test("the card version changes with anything the picture shows, and is the same on every call", async () => {
  const { linkCardVersion } = await import("../lib/linkCardCore.js");
  const base = { name: "Sharma Sweets", style: "sunset", target: "offers", line: "Fresh daily" };
  assert.equal(linkCardVersion(base), linkCardVersion({ ...base }));
  for (const change of [{ name: "Sharma Sweet" }, { style: "night" }, { target: "shop" }, { line: "Fresh daily!" }]) {
    assert.notEqual(linkCardVersion(base), linkCardVersion({ ...base, ...change }), JSON.stringify(change));
  }
});

test("a name with a combining accent still counts as drawable", () => {
  assert.equal(drawable("Cafe\u0301 Bakery"), true);
});

test("the picture button says what is inside, never 'tap' (a still picture can't be tapped)", async () => {
  const { shareChip } = await import("../lib/linkCardCore.js");
  for (const t of ["offers", "shop", "x"]) assert.ok(shareChip(t) && !/tap/i.test(shareChip(t)));
});
