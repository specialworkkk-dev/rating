import assert from "node:assert/strict";
import test from "node:test";
import { checkPassword } from "../lib/dealsAccessCore.js";
import { cryptoRandomInt, generatePassword, looksGuessable } from "../lib/dealsPasswordGen.js";

test("guessable digit strings are recognised", () => {
  for (const s of ["111111", "123456", "654321", "121212", "123123", "345678", "100000", "555123", "987654", "112233", "445566", "789012", "210987"]) assert.ok(looksGuessable(s), s);
  for (const s of ["407186", "820539", "315728", "962047"]) assert.ok(!looksGuessable(s), s);
});

test("10,000 generated passwords are six digits, pass the sign-in rule and are not guessable", () => {
  const r = cryptoRandomInt();
  const seen = new Set();
  for (let i = 0; i < 10000; i++) {
    const p = generatePassword(r);
    assert.match(p, /^\d{6}$/);
    assert.equal(checkPassword(p), null, p);
    assert.ok(!looksGuessable(p), p);
    seen.add(p);
  }
  assert.ok(seen.size > 9000, "passwords should be spread out");
});

test("a broken random source still gives a usable password", () => {
  const p = generatePassword(() => 1); // always 1: every try is 111111
  assert.equal(checkPassword(p), null);
});

test("every six-digit password the sign-in rule refuses is also one the generator avoids (checked for all 1,000,000)", () => {
  const missed = [];
  for (let n = 0; n < 1000000; n++) {
    const s = String(n).padStart(6, "0");
    if (checkPassword(s) !== null && !looksGuessable(s)) missed.push(s);
  }
  assert.deepEqual(missed, []);
});
