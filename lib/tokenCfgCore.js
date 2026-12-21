// Admin → Token → "Token settings": the rules for what the admin may save.
// Pure logic: no database, no framework (so `npm test` can run it with plain Node).
// Public things only. The burn wallet's private key is NEVER stored by the app.
import { getAddress, isAddress } from "ethers/address"; // just the address part: the whole library is slow to load
import { MAX_HOLD_DISCOUNT_PCT } from "./pricing.js";

export const NETWORK_IDS = ["local", "bsc-testnet", "bsc"];
export const ADDRESS_FIELDS = ["token", "vesting", "liquidity", "pair", "reserve"];
export const CFG_FIELDS = ["network", "rpc", ...ADDRESS_FIELDS, "startDay", "perRating", "maxPerDay", "perShopDaily", "holdMin", "holdRatio", "tiers"];
export const MAX_TIERS = 6;
export const MAX_PER_RATING = 100_000;
export const MAX_PER_DAY_LIMIT = 1_000_000_000;

const FIELD_LABELS = {
  network: "Network",
  rpc: "Node address",
  token: "Token contract",
  vesting: "Team lock contract",
  liquidity: "Liquidity wallet",
  pair: "PancakeSwap pool",
  reserve: "Burn reserve wallet",
  startDay: "First burn day",
  perRating: "RBT burned per rating",
  maxPerDay: "Most RBT burned in a day",
  perShopDaily: "Ratings one shop can earn burn for in a day",
  holdMin: "Check a day before burning when it has at least this many ratings",
  holdRatio: "…and it is this many times the usual day",
  tiers: "Owner discount levels",
};
export const fieldLabel = (k) => FIELD_LABELS[k] || k;

const blank = (v) => v == null || (typeof v === "string" && v.trim() === "");

/** Discount levels typed by the admin. Returns { tiers } (sorted) or { error }. */
export function validateTiers(list) {
  if (!Array.isArray(list)) return { error: "Discount levels must be a list" };
  if (list.length > MAX_TIERS) return { error: `At most ${MAX_TIERS} discount levels` };
  const tiers = [];
  for (const row of list) {
    const min = Number(row?.min);
    const pct = Number(row?.pct);
    if (!Number.isFinite(min) || min <= 0 || min > 1_000_000_000) return { error: "Each level needs an amount of RBT above 0" };
    if (!Number.isInteger(pct) || pct < 1 || pct > MAX_HOLD_DISCOUNT_PCT) return { error: `Each discount must be a whole number from 1 to ${MAX_HOLD_DISCOUNT_PCT}%` };
    tiers.push({ min, pct });
  }
  tiers.sort((a, b) => a.min - b.min);
  for (let i = 1; i < tiers.length; i++) {
    if (tiers[i].min === tiers[i - 1].min) return { error: "Two levels have the same amount of RBT" };
    if (tiers[i].pct <= tiers[i - 1].pct) return { error: "A bigger holding must give a bigger discount" };
  }
  return { tiers };
}

/**
 * Check what the admin typed. Empty means "not set here" (the Vercel setting, if any, is used instead).
 * @returns {{ value: object } | { error: string }}
 */
export function cleanTokenCfg(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Bad request" };
  const out = {};

  if (blank(body.network)) out.network = null;
  else if (NETWORK_IDS.includes(body.network)) out.network = body.network;
  else return { error: "Choose the local test chain, the BNB test network or the BNB Smart Chain" };

  if (blank(body.rpc)) out.rpc = null;
  else {
    let u;
    try {
      u = new URL(String(body.rpc).trim());
    } catch {
      return { error: "The node address doesn’t look right" };
    }
    const local = ["localhost", "127.0.0.1"].includes(u.hostname);
    if ((u.protocol !== "https:" && !(local && u.protocol === "http:")) || u.username || u.password || String(body.rpc).length > 300) {
      return { error: "The node address must start with https://" };
    }
    out.rpc = u.href;
  }

  for (const k of ADDRESS_FIELDS) {
    if (blank(body[k])) out[k] = null;
    else {
      const s = String(body[k]).trim();
      if (!isAddress(s)) return { error: `${fieldLabel(k)} isn’t a valid address (it starts with 0x and has 42 characters)` };
      out[k] = getAddress(s);
    }
  }

  if (blank(body.startDay)) out.startDay = null;
  else {
    const s = String(body.startDay).trim();
    const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : null;
    if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return { error: "Choose a real date for the first burn day" };
    out.startDay = s;
  }

  if (blank(body.perRating)) out.perRating = null;
  else {
    const n = Number(body.perRating);
    if (!Number.isFinite(n) || n <= 0 || n > MAX_PER_RATING) return { error: `RBT burned per rating must be above 0 and at most ${MAX_PER_RATING}` };
    out.perRating = n;
  }
  if (blank(body.maxPerDay)) out.maxPerDay = null;
  else {
    const n = Number(body.maxPerDay);
    if (!Number.isInteger(n) || n <= 0 || n > MAX_PER_DAY_LIMIT) return { error: "The most RBT burned in a day must be a whole number above 0" };
    out.maxPerDay = n;
  }

  if (blank(body.perShopDaily)) out.perShopDaily = null;
  else {
    const n = Number(body.perShopDaily);
    if (!Number.isInteger(n) || n < 1 || n > 1_000_000) return { error: "Ratings per shop per day must be a whole number from 1 to 1,000,000" };
    out.perShopDaily = n;
  }
  if (blank(body.holdMin)) out.holdMin = null;
  else {
    const n = Number(body.holdMin);
    if (!Number.isInteger(n) || n < 0 || n > 100_000_000) return { error: "The “check a big day” number must be a whole number (0 = never check)" };
    out.holdMin = n;
  }
  if (blank(body.holdRatio)) out.holdRatio = null;
  else {
    const n = Number(body.holdRatio);
    if (!Number.isFinite(n) || n < 1.5 || n > 100) return { error: "“Times the usual day” must be between 1.5 and 100" };
    out.holdRatio = n;
  }

  if (body.tiers == null || (Array.isArray(body.tiers) && body.tiers.length === 0)) out.tiers = null;
  else {
    const r = validateTiers(body.tiers);
    if (r.error) return { error: r.error };
    out.tiers = r.tiers;
  }
  return { value: out };
}

/** Which fields differ between the saved settings and the new ones (for the change log). */
export function changedFields(before = {}, after = {}) {
  return CFG_FIELDS.filter((k) => JSON.stringify(before?.[k] ?? null) !== JSON.stringify(after?.[k] ?? null));
}

const short = (v) => (typeof v === "string" && v.startsWith("0x") && v.length > 12 ? `${v.slice(0, 6)}…${v.slice(-4)}` : v);
const show = (k, v) => (v == null ? "not set" : k === "tiers" ? v.map((t) => `${t.min}:${t.pct}%`).join(", ") : k === "rpc" ? "(changed)" : String(short(v)));

/** A short line per changed field, e.g. "Network: not set → bsc-testnet". */
export function describeChanges(before = {}, after = {}) {
  return changedFields(before, after).map((k) => `${fieldLabel(k)}: ${show(k, before?.[k] ?? null)} → ${show(k, after?.[k] ?? null)}`);
}
