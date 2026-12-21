import assert from "node:assert/strict";
import test from "node:test";
import { ACCESS_DAYS, checkPassword, cookieName, makeToken, readToken } from "../lib/dealsAccessCore.js";

const SECRET = "test-secret";
const SHOP = "0123456789abcdef01234567";

test("a genuine note reads back the shop and password version", () => {
  const t = makeToken(SECRET, SHOP, 3);
  assert.deepEqual(readToken(SECRET, t), { shopId: SHOP, ver: 3 });
});

test("a note signed with another secret, or edited, is refused", () => {
  const t = makeToken(SECRET, SHOP, 1);
  assert.equal(readToken("other", t), null);
  const [id, ver, exp, sig] = t.split(".");
  assert.equal(readToken(SECRET, [ "ffffffffffffffffffffffff", ver, exp, sig ].join(".")), null); // another shop's id
  assert.equal(readToken(SECRET, [id, "9", exp, sig].join(".")), null); // another version
  assert.equal(readToken(SECRET, [id, ver, String(Number(exp) + 1e9), sig].join(".")), null); // longer life
});

test("a note stops working after the period, and junk is refused", () => {
  const now = Date.now();
  const t = makeToken(SECRET, SHOP, 0, now);
  assert.ok(readToken(SECRET, t, now + (ACCESS_DAYS - 1) * 86400e3));
  assert.equal(readToken(SECRET, t, now + (ACCESS_DAYS + 1) * 86400e3), null);
  for (const junk of [undefined, null, 5, "", "a.b.c", "x".repeat(300), `${SHOP}.1.2.3`]) assert.equal(readToken(SECRET, junk), null);
});

test("password rules: at least 6 characters, at most 72 bytes", () => {
  assert.ok(checkPassword("12345"));
  assert.equal(checkPassword("mango99"), null);
  for (const weak of ["123456", "111111", "password", "qwerty", "654321", "abcdef", "  123456  "]) assert.ok(checkPassword(weak), weak + " should be refused as too easy");
  assert.ok(checkPassword("a".repeat(73)));
  assert.ok(checkPassword(null));
  assert.equal(cookieName("lari-fruits"), "rb_dl_lari-fruits");
});
