// "Something is wrong" in the customer app: what may be sent, and what it is kept as.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanReport, REPORT_ID_RE, REPORT_KINDS, reportChoices, reportId, reportStatus } from "../lib/reportCore.js";
import { NB } from "../lib/nearbyLang.js";

const D = "a".repeat(24);
const S = "b".repeat(24);

test("on a product all four, on a shop's page only what is about the shop", () => {
  assert.deepEqual(reportChoices(true), ["price", "place", "closed", "gone"]);
  assert.deepEqual(reportChoices(false), ["place", "closed"]);
  for (const k of Object.values(REPORT_KINDS)) for (const l of ["en", "hi", "gu"]) assert.ok(NB[l][k.word]);
});

test("only a real shop link, a known problem and, where needed, a product are accepted", () => {
  assert.deepEqual(cleanReport({ slug: "raju-veg", kind: "price", deal: D }), { slug: "raju-veg", kind: "price", deal: D });
  assert.deepEqual(cleanReport({ slug: "raju-veg", kind: "closed", deal: D }), { slug: "raju-veg", kind: "closed", deal: null }); // about the shop, whichever product was open
  for (const bad of [null, {}, { slug: "x" }, { slug: "x", kind: "rude" }, { slug: "x", kind: "toString" }, { slug: "x", kind: "price" }, { slug: "x", kind: "gone", deal: "1" }, { slug: "x", kind: "price", deal: { $ne: null } }, { slug: { $ne: 1 }, kind: "place" }, { slug: "a b", kind: "place" }, { slug: "", kind: "place" }, { slug: "x".repeat(61), kind: "place" }, { slug: "x", kind: ["price"], deal: D }]) assert.equal(cleanReport(bad), null, JSON.stringify(bad));
});

test("the same problem has one id, and the admin's ids are checked", () => {
  assert.equal(reportId(S, null, "closed"), `${S}:-:closed`);
  for (const id of [reportId(S, null, "closed"), reportId(S, D, "price")]) assert.match(id, REPORT_ID_RE);
  for (const id of ["", `${S}:-:rude`, `${S}:x:price`, `${S}:-:closed\n`, `x${S}:-:closed`]) assert.doesNotMatch(id, REPORT_ID_RE);
  assert.deepEqual([{}, { again: true }, { again: true, solvedAt: new Date() }].map(reportStatus), ["new", "again", "solved"]);
});

test("nothing about the customer is kept, and a deleted shop's reports go with it", () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  assert.doesNotMatch(read("models/CustomerReport.js"), /\b(ip|phone|device|who|lat|lng|email)\s*:/i);
  assert.match(read("lib/deleteShop.js"), /CustomerReport\.deleteMany\(\{ shopId: sid \}\)/);
  assert.match(read("lib/ensureIndexes.js"), /MODELS = \[[^\]]*CustomerReport/);
});
