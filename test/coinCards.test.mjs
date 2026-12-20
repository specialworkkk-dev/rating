// Run with: npm test
import assert from "node:assert/strict";
import test from "node:test";
import {
  CARD_SIZES, LIMITS, cardTexts, chatFromTelegramUrl, cleanCaption, cleanCardFields, cleanChatTarget,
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
