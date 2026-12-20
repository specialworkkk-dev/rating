// Run with: npm test
import assert from "node:assert/strict";
import test from "node:test";
import {
  CARD_BACKGROUNDS, CARD_LAYOUTS, CARD_SIZES, CARD_THEMES, DEFAULT_CARD, LIMITS, cardTexts, chatFromTelegramUrl, cleanCaption, cleanCardFields, cleanChatTarget,
  findHypeWords, isCardSize, pngSize, postUrl,
} from "../lib/coinCards.js";

test("card fields are cleaned and capped", () => {
  const f = cleanCardFields({ type: "burn", theme: "fire", size: "wide", emoji: "🔥", title: "x".repeat(200), message: "a\u0000b\nc", bigNumber: "50,000", disclaimer: false });
  assert.equal(f.type, "burn");
  assert.equal(f.theme, "fire");
  assert.equal(f.size, "wide");
  assert.equal(f.title.length, LIMITS.title);
  assert.equal(f.message, "a b c"); // control characters and line breaks become spaces
  assert.equal(f.disclaimer, false);
  assert.equal(f.logo, true);
});

test("unknown or hostile input falls back to safe defaults", () => {
  for (const bad of [null, undefined, "x", 5, [], { type: "nuke", theme: 5, size: {}, emoji: "💣", title: { a: 1 } }]) {
    const f = cleanCardFields(bad);
    assert.equal(f.type, "news");
    assert.equal(f.theme, "gold");
    assert.equal(f.size, "square");
    assert.equal(f.emoji, "");
    assert.equal(typeof f.title, "string");
  }
});

test("price and profit promises are found, plain news is not", () => {
  assert.deepEqual(findHypeWords("Burn report: 50,000 RBT burned. Not financial advice."), []);
  assert.deepEqual(findHypeWords("Join the community and ask anything"), []); // "pump" etc. only as whole words
  const found = findHypeWords("It will go to the MOON! Guaranteed 100x, risk-free.");
  for (const w of ["to the moon", "moon", "guaranteed", "100x", "risk-free"]) assert.ok(found.includes(w), w);
  assert.ok(findHypeWords("get   rich fast").includes("get rich"));
  assert.deepEqual(findHypeWords("the lunar module"), []);
  assert.deepEqual(findHypeWords(null), []);
});

test("a disclaimer that denies a promise is allowed, a promise is not", () => {
  for (const ok of ["No guarantee of any price.", "Nothing is guaranteed.", "We do not guarantee any returns.", "This is not guaranteed", "Never guarantees anything"])
    assert.deepEqual(findHypeWords(ok), [], ok);
  assert.ok(findHypeWords("Returns are guaranteed!").includes("guaranteed"));
  assert.ok(findHypeWords("No risk. Guaranteed 10x").includes("10x"));
  assert.ok(findHypeWords("not only that, it is guaranteed to rise").includes("guaranteed"));
});

test("the text of a card is gathered for the check", () => {
  const f = cleanCardFields({ title: "T", message: "M", bigNumber: "1", bigLabel: "L", dateLine: "D", footer: "F" });
  assert.equal(cardTexts(f), "T\nM\n1\nL\nD\nF");
});

test("caption: plain text, line breaks kept, capped", () => {
  assert.equal(cleanCaption("Hi\r\n\r\n\r\n\r\nthere \u0000\t "), "Hi\n\nthere");
  assert.equal(cleanCaption("x".repeat(5000)).length, LIMITS.caption);
  assert.equal(cleanCaption(null), "");
});

test("channel target: public names and numeric ids only", () => {
  assert.equal(cleanChatTarget("ReviewBoosterRBT"), "@ReviewBoosterRBT");
  assert.equal(cleanChatTarget("@ReviewBoosterRBT"), "@ReviewBoosterRBT");
  assert.equal(cleanChatTarget("https://t.me/ReviewBoosterRBT"), "@ReviewBoosterRBT");
  assert.equal(cleanChatTarget("t.me/ReviewBoosterRBT/12"), "@ReviewBoosterRBT");
  assert.equal(cleanChatTarget("-1001234567890"), "-1001234567890");
  for (const bad of ["", "abc", "t.me/+AbCdEf", "@a b", "1234", "-12", "https://evil.com/ReviewBoosterRBT", null, 5]) assert.equal(cleanChatTarget(bad), null, String(bad));
});

test("channel name from the saved Telegram link", () => {
  assert.equal(chatFromTelegramUrl("https://t.me/ReviewBoosterRBT"), "@ReviewBoosterRBT");
  assert.equal(chatFromTelegramUrl("https://t.me/ReviewBoosterRBT/"), "@ReviewBoosterRBT");
  assert.equal(chatFromTelegramUrl("https://t.me/+AbCdEfGh"), null);
  assert.equal(chatFromTelegramUrl("https://example.com/ReviewBoosterRBT"), null);
});

test("link to a posted message", () => {
  assert.equal(postUrl("@Chan_nel1", 42), "https://t.me/Chan_nel1/42");
  assert.equal(postUrl("-1001234567890", 42), null);
  assert.equal(postUrl("@Chan_nel1", null), null);
});

test("PNG size is read from the header; only card sizes are accepted", () => {
  const png = (w, h) => {
    const b = new Uint8Array(33);
    b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    const dv = new DataView(b.buffer);
    dv.setUint32(16, w);
    dv.setUint32(20, h);
    return b;
  };
  assert.deepEqual(pngSize(png(1080, 1080)), { w: 1080, h: 1080 });
  for (const z of CARD_SIZES) assert.ok(isCardSize(pngSize(png(z.w, z.h))));
  assert.equal(isCardSize(pngSize(png(500, 500))), false);
  assert.equal(pngSize(new Uint8Array(40)), null); // not a PNG
  assert.equal(pngSize(new Uint8Array(3)), null);
  assert.equal(isCardSize(null), false);
});

test("layouts, backgrounds, themes and sizes: a bad value falls back to the original look", () => {
  const c = cleanCardFields({ layout: "evil", bg: "<script>", theme: "x", size: "huge" });
  assert.equal(c.layout, "classic");
  assert.equal(c.bg, "rings");
  assert.equal(c.theme, "gold");
  assert.equal(c.size, "square");
  assert.deepEqual(cleanCardFields({}).stats, []); // old cards (no new fields) look exactly as before
  for (const l of CARD_LAYOUTS) assert.equal(cleanCardFields({ layout: l.id }).layout, l.id);
  for (const b of CARD_BACKGROUNDS) assert.equal(cleanCardFields({ bg: b.id }).bg, b.id);
  assert.ok(CARD_THEMES.length >= 10 && CARD_LAYOUTS.length >= 5 && CARD_SIZES.length >= 4 && CARD_BACKGROUNDS.length >= 5);
  assert.equal(new Set(CARD_THEMES.map((t) => t.id)).size, CARD_THEMES.length);
  for (const t of CARD_THEMES) for (const k of ["bg1", "bg2", "accent", "text", "onAccent"]) assert.match(t[k], /^#[0-9a-f]{6}$/i, `${t.id}.${k}`);
  assert.equal(DEFAULT_CARD.layout, "classic");
});

test("stats row: at most 3, needs a number, plain text only, and is checked for promises", () => {
  const c = cleanCardFields({
    stats: [{ value: "1,200", label: "scans" }, { value: "", label: "no number" }, null, "x", { value: "<b>5</b>", label: "a".repeat(80) }, { value: "3" }, { value: "4" }],
  });
  assert.equal(c.stats.length, 3);
  assert.equal(c.stats[0].value, "1,200");
  assert.ok(c.stats.every((x) => x.value.length <= LIMITS.statValue && x.label.length <= LIMITS.statLabel));
  assert.equal(c.stats[1].value, "<b>5</b>".slice(0, LIMITS.statValue)); // kept as literal text: the card is drawn on a canvas, never as HTML
  assert.deepEqual(cleanCardFields({ stats: "nope" }).stats, []);
  assert.deepEqual(findHypeWords(cardTexts(cleanCardFields({ title: "Hi", stats: [{ value: "100x", label: "guaranteed" }] }))).sort(), ["100x", "guaranteed"]);
});

test("every card size has its own distinct pixel size, and story / banner are included", () => {
  const ids = CARD_SIZES.map((s) => s.id);
  assert.ok(ids.includes("story") && ids.includes("banner"));
  assert.equal(new Set(CARD_SIZES.map((s) => `${s.w}x${s.h}`)).size, CARD_SIZES.length);
  assert.equal(cleanCardFields({ size: "story" }).size, "story");
});
