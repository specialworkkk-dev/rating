// The rules that keep the apps right with very many shops, products and phones: search distances, shared networks, day limits, cache times.
import assert from "node:assert/strict";
import test from "node:test";
import { ASK, DAY, freeOf, isShared, STORE } from "../lib/crowdLimitCore.js";
import { boxAround, byDistance, inBox, nextStep, otherWords, searchWord, STEPS_CLOSE, STEPS_FAR, STEPS_WIDE, trustedKm } from "../lib/dealsArea.js";
import { distanceKm, matchesQuery } from "../lib/dealsCore.js";
import { listCacheSeconds, searchCacheSeconds } from "../lib/economyCore.js";
import { asMade, inPieces } from "../lib/fileStream.js";
import { memLimit } from "../lib/memLimit.js";
import { cleanEvent } from "../lib/nearbyEventsCore.js";

test("only an Indian IPv4 address counts as shared by many customers", () => {
  assert.equal(isShared("49.36.12.7", "IN"), true);
  assert.equal(isShared("49.36.12.7", ""), true, "the host didn't say where: don't block customers");
  assert.equal(isShared("49.36.12.7", "US"), false);
  assert.equal(isShared("::ffff:49.36.12.7", "IN"), true, "the same address written the IPv6 way");
  assert.equal(isShared("2401:4900:1c5f:12aa", "IN"), false, "one phone or one home");
  assert.equal(isShared("", "IN"), false);
});

test("a shared network may do more than one phone, never less, and the first few cost nothing", () => {
  for (const t of [ASK, STORE, DAY]) for (const [k, l] of Object.entries(t)) assert.ok(l.many > l.one && l.one > 0, k);
  assert.equal(freeOf(30), 5);
  assert.equal(freeOf(10_000), 500);
});

test("a flood of one kind of counter does not reset another kind, and drops its own oldest first", () => {
  const o = { limit: 1, windowMs: 600_000 };
  assert.equal(memLimit("me", { ...o, bucket: "scale-a" }).ok, true);
  for (let i = 0; i < 20_050; i++) memLimit(`x${i}`, { ...o, bucket: "scale-b" });
  assert.equal(memLimit("me", { ...o, bucket: "scale-a" }).ok, false, "still counted");
  assert.equal(memLimit("x20040", { ...o, bucket: "scale-b" }).ok, false, "a late one is still counted");
  assert.equal(memLimit("x0", { ...o, bucket: "scale-b" }).ok, true, "the oldest made room");
});

test("the distance a box is trusted for never reaches past its sides", () => {
  for (const lat of [0, 8.1, 23.02, 34.5, 60, -33, 80]) {
    const c = { lat, lng: 72.57 };
    for (const deg of [...STEPS_CLOSE, ...STEPS_WIDE, ...STEPS_FAR]) {
      const km = trustedKm(c, deg);
      const b = boxAround(c, deg);
      assert.ok(km > 0);
      // Walk around the circle: every point at that distance must be inside the box.
      for (let a = 0; a < 360; a += 5) {
        const rad = (a * Math.PI) / 180;
        const p = { lat: c.lat + (Math.cos(rad) * km) / 111.2, lng: c.lng + (Math.sin(rad) * km) / (111.2 * Math.cos((c.lat * Math.PI) / 180)) };
        if (Math.abs(p.lat) < 89 && distanceKm(c, p) <= km) assert.ok(inBox(b, p), `lat ${lat}, ${deg} degrees, towards ${a}`);
      }
    }
  }
});

test("the next box is much wider when there is almost nothing here, but never past the last", () => {
  assert.equal(nextStep(0, 9, 5), 3);
  assert.equal(nextStep(0, 9, 100), 1);
  assert.equal(nextStep(7, 9, 0), 8);
  assert.equal(nextStep(8, 9, 0), 9, "past the last: finished");
});

test("shops at the same distance always come in the same order", () => {
  const a = { d: 1, name: "Apna", id: "2" };
  assert.deepEqual([{ d: 1, name: "Zed", id: "1" }, { d: 1, name: "Apna", id: "3" }, a, { d: 0.5, name: "Zz", id: "9" }].sort(byDistance).map((x) => x.id), ["9", "2", "3", "1"]);
});

test("a search asks the database for the longest word, and for the others when that one is common", () => {
  assert.equal(searchWord("a tomato"), "tomato");
  assert.deepEqual(otherWords("a tomato red fresh"), ["fresh", "red"]);
  assert.deepEqual(otherWords("tomato"), []);
  assert.equal(new RegExp(searchWord("a.b(c")).test("a.b(c"), true, "signs are taken as they are");
});

test("the pattern for the database finds everything the exact check finds, also with dotted letters and other digits", () => {
  for (const [q, name] of [["ज़ीरा", "ज़ीरा चावल"], ["जीरा", "ज़ीरा"], ["ફળ", "ફ઼ળ"], ["5 kg", "५ KG चावल"], ["Tomato", "RED TOMATO"], ["क़लम", "क़लम"]]) {
    if (matchesQuery(q, [name])) assert.ok(new RegExp(searchWord(q), "i").test(name), `${q} in ${name}`);
  }
});

test("a search is never kept longer than a list", () => {
  for (const eco of [false, true]) for (const k of ["max", "shared", "swr"]) assert.ok(searchCacheSeconds(eco)[k] <= listCacheSeconds(eco)[k], k);
});

test("a product is counted once however its id was written", () => {
  assert.deepEqual(cleanEvent(["r", "64B000000000000000000ABC", "share"]), ["r", "64b000000000000000000abc", "share"]);
});

test("a big file sent in pieces is the same file", async () => {
  const file = Buffer.from(Array.from({ length: 700_001 }, (_, i) => i % 251));
  assert.ok(Buffer.from(await new Response(inPieces(file)).arrayBuffer()).equals(file));
  assert.equal(await new Response(inPieces("")).text(), "");
  assert.equal(await new Response(inPieces("₹ ગુજરાતી")).text(), "₹ ગુજરાતી");
});

test("a file that fails while it is made fails the download: never half a file that looks whole", async () => {
  async function* good() { yield "a"; yield ""; yield "b"; }
  async function* broken() { yield "a"; throw new Error("database gone"); }
  assert.equal(await new Response(asMade(good())).text(), "ab");
  await assert.rejects(new Response(asMade(broken())).text());
});
