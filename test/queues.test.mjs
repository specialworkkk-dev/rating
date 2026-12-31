import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cutGroups, handled, inGroup, sumTotals } from "../lib/pushGroupsCore.js";

const id = (i) => createHash("sha256").update(`p${i}`).digest("base64url").slice(0, 32);
const has = (g, x) => (!g.from || x >= g.from) && (!g.to || x < g.to);

test("every phone is in exactly one group, and the groups are about the same size", () => {
  const ids = Array.from({ length: 40_000 }, (_, i) => id(i));
  for (const phones of [0, 1, 2000, 2001, 40_000]) {
    const groups = cutGroups(phones);
    assert.equal(groups.length, Math.max(1, Math.ceil(phones / 2000)));
    const n = groups.map((g) => ids.filter((x) => has(g, x)).length);
    assert.equal(n.reduce((a, b) => a + b), ids.length);
    if (phones === 40_000) assert.ok(Math.max(...n) < 2400 && Math.min(...n) > 1600, String(n));
  }
});

test("with very many phones the groups still cover everything without a gap", () => {
  const groups = cutGroups(10_000_000);
  assert.equal(groups.length, 4096);
  assert.equal(groups[0].from, "");
  assert.equal(groups.at(-1).to, "");
  for (let i = 1; i < groups.length; i++) {
    assert.equal(groups[i].from, groups[i - 1].to);
    if (i > 1) assert.ok(groups[i].from > groups[i - 1].from);
  }
  assert.deepEqual(inGroup(groups[0]), { $lt: groups[0].to });
  assert.deepEqual(inGroup({ from: "", to: "" }), {});
});

test("the groups' numbers add up, also when some have none yet", () => {
  const t = sumTotals([{ sent: 5, nothingNear: 2, why: { noShop: 2 }, removed: 1 }, undefined, { sent: 3, failed: 1, capped: 4 }]);
  assert.deepEqual(t, { sent: 8, nothingNear: 2, why: { noShop: 2, closed: 0, noDeal: 0 }, capped: 4, removed: 1, failed: 1 });
  assert.equal(handled(t), 15);
});

test("ratings, scans and feedback never go through a queue", () => {
  for (const p of ["app/api/rating/route.js", "app/api/scan/route.js", "app/api/feedback/route.js"]) assert.ok(!/countQueue|queueCounts|lib\/redis/.test(readFileSync(new URL(`../${p}`, import.meta.url), "utf8")), p);
});
