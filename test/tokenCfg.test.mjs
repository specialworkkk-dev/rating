// Run with: npm test   (plain Node, no database or blockchain needed)
import assert from "node:assert/strict";
import test from "node:test";
import { changedFields, cleanTokenCfg, describeChanges, validateTiers } from "../lib/tokenCfgCore.js";

const ADDR = "0x52908400098527886E0F7030069857D2E4169EE7"; // a valid, checksummed address

test("empty form means 'nothing set here'", () => {
  const { value } = cleanTokenCfg({});
  assert.deepEqual(value, { network: null, rpc: null, token: null, vesting: null, liquidity: null, pair: null, reserve: null, startDay: null, perRating: null, maxPerDay: null, perShopDaily: null, holdMin: null, holdRatio: null, tiers: null });
});

test("a good form is cleaned (address checksummed, numbers parsed)", () => {
  const { value, error } = cleanTokenCfg({ network: "bsc-testnet", token: ADDR.toLowerCase(), startDay: "2026-12-20", perRating: "10", maxPerDay: "500000", tiers: [{ min: "50000", pct: "25" }, { min: 10000, pct: 10 }] });
  assert.equal(error, undefined);
  assert.equal(value.network, "bsc-testnet");
  assert.equal(value.token, ADDR);
  assert.equal(value.startDay, "2026-12-20");
  assert.equal(value.perRating, 10);
  assert.equal(value.maxPerDay, 500000);
  assert.deepEqual(value.tiers, [{ min: 10000, pct: 10 }, { min: 50000, pct: 25 }]);
});

test("bad network, bad addresses and bad dates are refused", () => {
  assert.ok(cleanTokenCfg({ network: "ethereum" }).error);
  assert.ok(cleanTokenCfg({ token: "0x123" }).error);
  assert.ok(cleanTokenCfg({ token: "not an address" }).error);
  assert.ok(cleanTokenCfg({ liquidity: ADDR.slice(0, -1) }).error);
  assert.ok(cleanTokenCfg({ startDay: "2026-02-30" }).error);
  assert.ok(cleanTokenCfg({ startDay: "20-12-2026" }).error);
});

test("numbers must be sensible", () => {
  for (const bad of [0, -5, "abc", 1e9]) assert.ok(cleanTokenCfg({ perRating: bad }).error, `perRating ${bad}`);
  for (const bad of [0, -1, 1.5, "x", 2e9]) assert.ok(cleanTokenCfg({ maxPerDay: bad }).error, `maxPerDay ${bad}`);
});

test("node address must be https (http only for the local chain)", () => {
  assert.ok(cleanTokenCfg({ rpc: "http://example.com" }).error);
  assert.ok(cleanTokenCfg({ rpc: "javascript:alert(1)" }).error);
  assert.ok(cleanTokenCfg({ rpc: "https://user:pw@node.example.com" }).error);
  assert.equal(cleanTokenCfg({ rpc: "https://node.example.com/abc" }).value.rpc, "https://node.example.com/abc");
  assert.equal(cleanTokenCfg({ rpc: "http://127.0.0.1:8545" }).value.rpc, "http://127.0.0.1:8545/");
});

test("discount levels: bigger holding must give a bigger discount", () => {
  assert.ok(validateTiers([{ min: 10000, pct: 25 }, { min: 50000, pct: 10 }]).error);
  assert.ok(validateTiers([{ min: 10000, pct: 10 }, { min: 10000, pct: 20 }]).error);
  assert.ok(validateTiers([{ min: 0, pct: 10 }]).error);
  assert.ok(validateTiers([{ min: 100, pct: 51 }]).error);
  assert.ok(validateTiers([{ min: 100, pct: 2.5 }]).error);
  assert.ok(validateTiers(new Array(7).fill(0).map((_, i) => ({ min: i + 1, pct: i + 1 }))).error);
  assert.deepEqual(validateTiers([{ min: 5, pct: 1 }]).tiers, [{ min: 5, pct: 1 }]);
});

test("change log", () => {
  const before = cleanTokenCfg({ network: "bsc-testnet" }).value;
  const after = cleanTokenCfg({ network: "bsc", token: ADDR }).value;
  assert.deepEqual(changedFields(before, after), ["network", "token"]);
  assert.deepEqual(describeChanges(before, after), ["Network: bsc-testnet → bsc", "Token contract: not set → 0x5290…9EE7"]);
  assert.deepEqual(changedFields(after, after), []);
});

test("fake-rating protection settings: whole numbers in range, empty means default", () => {
  const ok = cleanTokenCfg({ perShopDaily: "300", holdMin: "0", holdRatio: "2.5" });
  assert.equal(ok.error, undefined);
  assert.deepEqual([ok.value.perShopDaily, ok.value.holdMin, ok.value.holdRatio], [300, 0, 2.5]);
  for (const bad of [{ perShopDaily: "0" }, { perShopDaily: "1.5" }, { perShopDaily: "-3" }, { perShopDaily: "abc" }, { holdMin: "-1" }, { holdMin: "2.5" }, { holdRatio: "1" }, { holdRatio: "101" }, { holdRatio: "x" }]) {
    assert.ok(cleanTokenCfg(bad).error, JSON.stringify(bad));
  }
  assert.ok(describeChanges({ perShopDaily: null }, { perShopDaily: 200 })[0].includes("Ratings one shop can earn burn for in a day"));
});
