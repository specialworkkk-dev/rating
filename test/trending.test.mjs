import test from "node:test";
import assert from "node:assert/strict";
import { cleanMinLive, cleanWindow, dailySeries, liveDaysIn, pickGroups, rankProducts, scoreOf, windowKeys } from "../lib/trendingCore.js";
import { statId, STAT_FIELD } from "../lib/dealStatsCore.js";

const keys = windowKeys("2026-03-10", 7);

test("windowKeys: n days ending today, oldest first", () => {
  assert.equal(keys.length, 7);
  assert.equal(keys[0], "2026-03-04");
  assert.equal(keys[6], "2026-03-10");
  assert.equal(windowKeys("2026-03-02", 3)[0], "2026-02-28");
});

test("liveDaysIn: only the days inside the window count", () => {
  assert.equal(liveDaysIn(keys, "2026-03-01", "2026-03-10"), 7);
  assert.equal(liveDaysIn(keys, "2026-03-09", "2026-03-10"), 2);
  assert.equal(liveDaysIn(keys, "2026-03-01", "2026-03-05"), 2);
  assert.equal(liveDaysIn(keys, "2026-02-01", "2026-02-20"), 0);
  assert.equal(liveDaysIn(keys, "2026-03-10", "2026-03-10"), 1);
});

test("scoreOf: likes + shares, minus likes taken back, per day listed", () => {
  const s = scoreOf({ likes: 10, unlikes: 3, shares: 5 }, 4);
  assert.equal(s.net, 12);
  assert.equal(s.perDay, 3);
  assert.equal(scoreOf({}, 0).perDay, 0);
});

const P = (name, net, liveDays) => ({ name, net, liveDays, perDay: net / liveDays });

test("rankProducts: per day first, products listed too briefly are left out", () => {
  const { ranked, tooNew } = rankProducts([P("a", 30, 30), P("b", 8, 4), P("c", 9, 1), P("d", 0, 5)], 3);
  assert.deepEqual(ranked.map((p) => p.name), ["b", "a", "d"]);
  assert.equal(tooNew, 1);
});

test("rankProducts: with no activity at all, the one listed longer ranks lower", () => {
  const { ranked } = rankProducts([P("short", 0, 3), P("long", 0, 30), P("mid", 0, 10)], 3);
  assert.deepEqual(ranked.map((p) => p.name), ["short", "mid", "long"]);
  // with the same score above zero, the longer-listed is stronger
  assert.deepEqual(rankProducts([P("x", 6, 3), P("y", 20, 10)], 3).ranked.map((p) => p.name), ["y", "x"]);
});

test("pickGroups: best, middle, weakest (weakest first), never overlapping", () => {
  const list = Array.from({ length: 20 }, (_, i) => P(`p${i}`, 20 - i, 1));
  const g = pickGroups(list, 5);
  assert.deepEqual(g.top.map((p) => p.name), ["p0", "p1", "p2", "p3", "p4"]);
  assert.deepEqual(g.low.map((p) => p.name), ["p19", "p18", "p17", "p16", "p15"]);
  assert.equal(g.mid.length, 5);
  const all = [...g.top, ...g.mid, ...g.low].map((p) => p.name);
  assert.equal(new Set(all).size, 15);
  // few products: groups shrink, no overlap
  for (const n of [0, 1, 2, 3, 4, 5, 8, 14]) {
    const h = pickGroups(Array.from({ length: n }, (_, i) => P(`q${i}`, n - i, 1)), 5);
    const names = [...h.top, ...h.mid, ...h.low].map((p) => p.name);
    assert.equal(new Set(names).size, names.length, `n=${n}`);
    assert.ok(names.length <= n);
  }
  assert.equal(pickGroups(Array.from({ length: 3 }, (_, i) => P(`r${i}`, 3 - i, 1))).low[0].name, "r2");
});

test("dailySeries: likes + shares for each day, zero where nothing happened", () => {
  const s = dailySeries([{ day: "2026-03-05", likes: 2, shares: 1 }, { day: "2026-03-10", likes: 1 }], keys);
  assert.deepEqual(s, [0, 3, 0, 0, 0, 0, 1]);
  assert.deepEqual(dailySeries([{ day: keys[0], likes: 2 }, { day: keys[0], likes: 3, shares: 1 }], keys), [6, 0, 0, 0, 0, 0, 0]); // two shops on one day
});

test("page choices fall back to safe values", () => {
  assert.equal(cleanWindow("7"), 7);
  assert.equal(cleanWindow("1000"), 30);
  assert.equal(cleanMinLive("5"), 5);
  assert.equal(cleanMinLive("0"), 3);
  assert.equal(cleanMinLive("abc"), 3);
});

test("daily row id and counters", () => {
  assert.equal(statId("abc", "2026-03-10"), "abc:2026-03-10");
  assert.deepEqual(STAT_FIELD, { like: "likes", unlike: "unlikes", share: "shares", directions: "directions" });
});

test("a map tap is worth 3 likes or shares, in the total and on the graph", () => {
  assert.equal(scoreOf({ likes: 2, unlikes: 1, shares: 1, directions: 4 }, 2).net, 14);
  assert.equal(scoreOf({ directions: 1 }, 1).directions, 1);
  assert.deepEqual(dailySeries([{ day: keys[0], likes: 1, unlikes: 1, directions: 2 }], keys)[0], 7);
  const { ranked } = rankProducts([{ name: "liked", ...scoreOf({ likes: 5 }, 5) }, { name: "gone to", ...scoreOf({ directions: 2 }, 5) }], 3);
  assert.deepEqual(ranked.map((p) => p.name), ["gone to", "liked"]);
});

import { smooth } from "../lib/trendingCore.js";
test("smooth: moving average, and a score never goes below 0", () => {
  assert.deepEqual(smooth([0, 3, 0, 6], 3), [0, 1.5, 1, 3]);
  assert.deepEqual(smooth([1, 2], 1), [1, 2]);
  assert.equal(scoreOf({ likes: 0, unlikes: 4, shares: 0 }, 5).net, 0);
});

import { bestDay, smoothSpan, trendOf } from "../lib/trendingCore.js";
test("trendOf: up, down, flat or no activity", () => {
  assert.equal(trendOf([0, 0, 0, 0, 0, 0]), "none");
  assert.equal(trendOf([1, 1, 2, 3, 5, 6]), "up");
  assert.equal(trendOf([6, 5, 3, 2, 1, 1]), "down");
  assert.equal(trendOf([3, 4, 3, 4, 3, 4]), "flat");
  assert.equal(trendOf([0, 0, 0, 0, 0, 1]), "up");
});
test("bestDay and smoothSpan", () => {
  assert.deepEqual(bestDay([0, 4, 2], ["a", "b", "c"]), { day: "b", value: 4 });
  assert.equal(bestDay([0, 0], ["a", "b"]), null);
  assert.deepEqual([7, 30, 90].map(smoothSpan), [1, 3, 7]);
});
