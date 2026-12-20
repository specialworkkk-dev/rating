import assert from "node:assert/strict";
import test from "node:test";
import { burnTokens, cappedTotal, spikeCheck, ticketsFromDay } from "../lib/burnGuard.js";
import { checkTicket, issueTicket, TICKET_MAX_AGE_MS, TICKET_MIN_AGE_MS } from "../lib/scanTicket.js";

const S = "test-secret";
const SHOP = "a".repeat(24);

test("a ticket is good only after the wait, once signed for this shop, and before it goes stale", () => {
  const t0 = 1_700_000_000_000;
  const tk = issueTicket(S, SHOP, t0);
  assert.match(tk, /^[0-9a-z]+\.[A-Za-z0-9_-]{12}\.[A-Za-z0-9_-]{22}$/);
  assert.deepEqual(checkTicket(S, tk, SHOP, t0 + 100), { ok: false, reason: "tooFast" });
  assert.deepEqual(checkTicket(S, tk, SHOP, t0 + TICKET_MIN_AGE_MS - 1), { ok: false, reason: "tooFast" });
  const ok = checkTicket(S, tk, SHOP, t0 + TICKET_MIN_AGE_MS);
  assert.equal(ok.ok, true);
  assert.match(ok.id, /^[0-9a-z]+\.[A-Za-z0-9_-]{12}$/);
  assert.equal(checkTicket(S, tk, SHOP, t0 + TICKET_MAX_AGE_MS).ok, true);
  assert.deepEqual(checkTicket(S, tk, SHOP, t0 + TICKET_MAX_AGE_MS + 1), { ok: false, reason: "stale" });
});

test("a ticket can't be forged, moved to another shop, or tampered with", () => {
  const t0 = 1_700_000_000_000;
  const tk = issueTicket(S, SHOP, t0);
  const now = t0 + 5000;
  assert.equal(checkTicket(S, tk, "b".repeat(24), now).reason, "bad"); // another shop
  assert.equal(checkTicket("other-secret", tk, SHOP, now).reason, "bad"); // another secret
  const [i, n, sig] = tk.split(".");
  assert.equal(checkTicket(S, `${(parseInt(i, 36) - 99999).toString(36)}.${n}.${sig}`, SHOP, now).reason, "bad"); // changed the time
  const last = sig.at(-1) === "A" ? "B" : "A"; // always a different character
  assert.equal(checkTicket(S, `${i}.${n}.${sig.slice(0, -1)}${last}`, SHOP, now).reason, "bad");
  for (const junk of ["", "x", "a.b.c", null, undefined, 5, {}, "x".repeat(500)]) assert.equal(checkTicket(S, junk, SHOP, now).ok, false);
  assert.equal(checkTicket(S, null, SHOP, now).reason, "missing");
  assert.equal(issueTicket("", SHOP), null);
  assert.equal(issueTicket(S, ""), null);
  assert.notEqual(issueTicket(S, SHOP, t0), issueTicket(S, SHOP, t0)); // every ticket is different
});

test("each shop counts for at most its daily share", () => {
  assert.deepEqual(cappedTotal([50, 400, 10], 300), { counted: 360, raw: 460, capped: 1 });
  assert.deepEqual(cappedTotal([], 300), { counted: 0, raw: 0, capped: 0 });
  assert.deepEqual(cappedTotal([50000], 300), { counted: 300, raw: 50000, capped: 1 });
  assert.deepEqual(cappedTotal([-5, NaN, 2.9, undefined], 300), { counted: 2, raw: 2, capped: 0 });
});

test("an unusually big day is held; a normal day or a small network is not", () => {
  assert.equal(spikeCheck({ counted: 5000, history: [] }).hold, true); // first big day: look once
  assert.equal(spikeCheck({ counted: 900, history: [] }).hold, false); // under the minimum
  assert.equal(spikeCheck({ counted: 5000, history: [4000, 4500, 4800] }).hold, false); // normal for this network
  assert.equal(spikeCheck({ counted: 15000, history: [4000, 4500, 4800] }).hold, true); // 3x+ the normal
  assert.equal(spikeCheck({ counted: 1000, history: [100, 120] }).hold, true);
  assert.equal(spikeCheck({ counted: 50000, history: [], holdMin: 0 }).hold, false); // 0 = never hold
  assert.equal(spikeCheck({ counted: 2000, history: [1000], holdRatio: 2 }).hold, true);
  assert.equal(spikeCheck({ counted: 1999, history: [1000], holdRatio: 2 }).hold, false);
  assert.equal(spikeCheck({ counted: 5000, history: [NaN, -1, 4000] }).normal, 4000);
});

test("burn amount: ratings x per rating, never above the daily cap", () => {
  assert.equal(burnTokens(50, 10, 100000), 500);
  assert.equal(burnTokens(50000, 10, 100000), 100000);
  assert.equal(burnTokens(0, 10, 100000), 0);
});

test("the ticket rule starts the day after the switch is turned on", () => {
  const dayOf = (d) => d.toISOString().slice(0, 10);
  const add = (k, n) => new Date(Date.parse(`${k}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  assert.equal(ticketsFromDay("2027-03-10T05:00:00Z", dayOf, add), "2027-03-11");
  assert.equal(ticketsFromDay(null, dayOf, add), null);
  assert.equal(ticketsFromDay("garbage", dayOf, add), null);
});
