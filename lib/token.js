// Review Booster Token (RBT): the daily burn and the admin's token figures.
//
// Each Indian calendar day, after it ends, the server burns
//   (real ratings that day) x TOKEN_BURN_PER_RATING
// tokens from the burn-pool wallet. Only the burn wallet's key is on the
// server; the team's 50% sits in a public time-lock contract.
//
// A day can never be burned twice: each day reserves one transaction number
// ("nonce") of the burn wallet before sending, and a retry reuses it, so at
// most one burn transaction can ever exist for that day.
import { randomUUID } from "node:crypto";
// Only the small parts are loaded with this file (cold starts of the owner pages import it); the part that talks to the blockchain is loaded when needed.
import { getAddress, isAddress } from "ethers/address";
import { formatEther, parseEther } from "ethers/utils";
import { connectDB } from "@/lib/db";
import { addDaysKey, dayKeysBetween } from "@/lib/stats";
import { burnTokens, cappedTotalBy, DEFAULT_HOLD_MIN, DEFAULT_HOLD_RATIO, DEFAULT_MAX_PER_DAY, DEFAULT_PER_SHOP_DAILY, HOLD_HISTORY_DAYS, lariDailyCap, spikeCheck, ticketsFromDay } from "@/lib/burnGuard";
import { ensureAllDailyCounts, istDayKey, istDayStart } from "@/lib/totals";
import Rating from "@/models/Rating";
import Shop from "@/models/Shop";
import ShopDay from "@/models/ShopDay";
import AppSetting from "@/models/AppSetting";
import TokenBurn from "@/models/TokenBurn";
import { getTokenSettings } from "@/lib/tokenSettings";
import { AUTO_WINDOW_DAYS, MAX_CATCH_UP_DAYS, autoWindowStart, isDayKey, isOutsideWindow, missedDayKeys } from "@/lib/burnWindow";

export const NETWORKS = {
  local: { label: "Local test chain", chainId: 31337, rpc: "http://127.0.0.1:8545", explorer: null, real: false },
  "bsc-testnet": { label: "BNB test network", chainId: 97, rpc: "https://data-seed-prebsc-1-s1.bnbchain.org:8545", explorer: "https://testnet.bscscan.com", real: false },
  bsc: { label: "BNB Smart Chain (real money)", chainId: 56, rpc: "https://bsc-dataseed.bnbchain.org", explorer: "https://bscscan.com", real: true },
};

export const INITIAL_SUPPLY = 1_000_000_000; // whole tokens
const LOW_GAS_BNB = 0.005;

const TOKEN_ABI = [
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function burn(uint256 value)",
  "function symbol() view returns (string)",
  "function teamUnlockedAtLaunch() view returns (uint256)",
];
const VESTING_ABI = [
  "function releasable(address token) view returns (uint256)",
  "function released(address token) view returns (uint256)",
  "function start() view returns (uint256)",
  "function duration() view returns (uint256)",
  "function cliff() view returns (uint256)",
  "function owner() view returns (address)",
];

const addr = (v) => (v && isAddress(v) ? getAddress(v) : null);

/**
 * Settings: addresses and the burn key from the environment, the three
 * switches from Admin → Token, plus a list of what still blocks burning.
 */
export async function tokenConfig() {
  const e = process.env;
  const s = await getTokenSettings();
  const f = s.cfg || {};
  // A value typed in Admin → Token wins; otherwise the Vercel setting of the same name is used.
  const sources = {};
  const pick = (key, adminValue, envValue) => {
    const has = adminValue != null && adminValue !== "";
    sources[key] = has ? "admin" : envValue != null && envValue !== "" ? "env" : null;
    return has ? adminValue : envValue;
  };
  const rawNetwork = pick("network", f.network, e.TOKEN_NETWORK);
  const networkKey = NETWORKS[rawNetwork] ? rawNetwork : null;
  const net = networkKey ? NETWORKS[networkKey] : null;
  const startRaw = pick("startDay", f.startDay, e.TOKEN_BURN_START);
  const perRatingRaw = pick("perRating", f.perRating, e.TOKEN_BURN_PER_RATING);
  const maxPerDayRaw = pick("maxPerDay", f.maxPerDay, e.TOKEN_MAX_BURN_PER_DAY);
  const perShopRaw = pick("perShopDaily", f.perShopDaily, e.TOKEN_MAX_RATINGS_PER_SHOP_DAY);
  const holdMinRaw = pick("holdMin", f.holdMin, e.TOKEN_HOLD_MIN);
  const holdRatioRaw = pick("holdRatio", f.holdRatio, e.TOKEN_HOLD_RATIO);
  const c = {
    networkKey,
    network: net,
    rpc: pick("rpc", f.rpc, e.TOKEN_RPC_URL) || net?.rpc || null,
    token: addr(pick("token", f.token, e.TOKEN_ADDRESS)),
    vesting: addr(pick("vesting", f.vesting, e.TOKEN_VESTING_ADDRESS)),
    liquidity: addr(pick("liquidity", f.liquidity, e.TOKEN_LIQUIDITY_WALLET)),
    pair: addr(pick("pair", f.pair, e.TOKEN_LP_PAIR)),
    reserve: addr(pick("reserve", f.reserve, e.TOKEN_BURN_RESERVE_WALLET)), // cold wallet holding the rest of the 20% (key never here)
    hasBurnKey: Boolean(e.TOKEN_BURN_WALLET_KEY), // the key itself only ever lives in Vercel, never in the database
    perRating: Number.isFinite(Number(perRatingRaw)) && Number(perRatingRaw) > 0 ? Number(perRatingRaw) : 10,
    maxPerDay: Number(maxPerDayRaw) > 0 ? Number(maxPerDayRaw) : DEFAULT_MAX_PER_DAY,
    // Anti-cheating rules (lib/burnGuard.js): a shop earns burn for at most this many ratings a day; an unusually
    // big day waits for the admin; and, once the ticket switch is on, only ticketed ratings count.
    perShopDaily: Number.isInteger(Number(perShopRaw)) && Number(perShopRaw) >= 1 ? Number(perShopRaw) : DEFAULT_PER_SHOP_DAILY,
    holdMin: holdMinRaw != null && String(holdMinRaw).trim() !== "" && Number.isInteger(Number(holdMinRaw)) && Number(holdMinRaw) >= 0 ? Number(holdMinRaw) : DEFAULT_HOLD_MIN,
    holdRatio: Number(holdRatioRaw) >= 1.5 ? Number(holdRatioRaw) : DEFAULT_HOLD_RATIO,
    ticketsFrom: s.ticketsRequired?.on ? ticketsFromDay(s.ticketsRequired.at, istDayKey, addDaysKey) : null,
    startDay: isDayKey(startRaw) ? startRaw : null,
    tiersAdmin: f.tiers || null,
    sources: { ...sources, tiers: f.tiers ? "admin" : e.TOKEN_DISCOUNT_TIERS ? "env" : null },
    ownersTold: s.ownersTold.on,
    legalOk: s.legalOk.on,
    burnsPaused: s.burnsPaused.on,
    holdDiscountOn: s.holdDiscount.on,
  };
  const problems = [];
  // A typo in a Vercel value must stop the burn, not silently fall back to a default amount.
  const typed = (v) => v != null && String(v).trim() !== "";
  if (typed(perRatingRaw) && !(Number(perRatingRaw) > 0)) problems.push("“RBT burned per rating” is not a positive number (Token settings, below)");
  if (typed(maxPerDayRaw) && !(Number(maxPerDayRaw) > 0)) problems.push("“Most RBT burned per day” is not a positive number (Token settings, below)");
  if (typed(perShopRaw) && !(Number.isInteger(Number(perShopRaw)) && Number(perShopRaw) >= 1)) problems.push("“Ratings one shop can earn burn for in a day” is not a whole number above 0 (Token settings, below)");
  if (typed(holdMinRaw) && !(Number.isInteger(Number(holdMinRaw)) && Number(holdMinRaw) >= 0)) problems.push("The “check a big day” number is not a whole number (Token settings, below)");
  if (typed(holdRatioRaw) && !(Number(holdRatioRaw) >= 1.5)) problems.push("“Times the usual day” must be at least 1.5 (Token settings, below)");
  if (typed(startRaw) && !c.startDay) problems.push("The first burn day is not a real date (use YYYY-MM-DD, Token settings below)");
  if (!networkKey) problems.push("The network is not chosen (Token settings, below)");
  if (!c.token) problems.push("The token contract address is not set (Token settings, below)");
  if (!c.hasBurnKey) problems.push("The burn wallet key is not set (TOKEN_BURN_WALLET_KEY, in Vercel only)");
  if (!typed(startRaw)) problems.push("The first burn day is not set (Token settings, below)");
  if (c.burnsPaused) problems.push("Daily burns are paused (switch above)");
  if (net?.real && !c.legalOk) problems.push("Real network: switch on “Lawyer & CA approved”, only after their written OK");
  if (net?.real && !c.ownersTold) problems.push("Real network: switch on “Owners told” first, so every owner agrees to the updated Terms");
  c.configured = Boolean(networkKey && c.token);
  c.canBurn = problems.length === 0;
  c.problems = problems;
  return c;
}

export const explorerTx = (c, hash) => (c.network?.explorer && hash ? `${c.network.explorer}/tx/${hash}` : null);
export const explorerAddress = (c, a) => (c.network?.explorer && a ? `${c.network.explorer}/address/${a}` : null);

async function chain(c) {
  const { Contract, JsonRpcProvider } = await import("ethers");
  const provider = new JsonRpcProvider(c.rpc, c.network.chainId, { staticNetwork: true });
  const token = new Contract(c.token, TOKEN_ABI, provider);
  return { provider, token };
}

async function burnWallet(c, provider) {
  const { Wallet } = await import("ethers");
  return new Wallet(process.env.TOKEN_BURN_WALLET_KEY, provider);
}

/** Every new rating on one Indian day, all shops together (one per phone per shop), before any anti-cheating rule. */
export async function ratingsOnDay(dayKey) {
  await ensureAllDailyCounts();
  const [row] = await ShopDay.aggregate([
    { $match: { day: dayKey } },
    { $group: { _id: null, n: { $sum: { $add: ["$happy", "$unhappy"] } } } },
  ]);
  return row?.n || 0;
}

/**
 * The ratings of one day that count toward the burn: each shop at most `perShopDaily`, and (once the ticket
 * switch has been on since before this day) only ratings that came with a genuine ticket.
 * Returns { counted, raw, capped, ticketRule }.
 */
export async function countedRatingsOnDay(dayKey, c) {
  const raw = await ratingsOnDay(dayKey);
  const ticketRule = Boolean(c.ticketsFrom && dayKey >= c.ticketsFrom);
  const from = istDayStart(dayKey);
  const to = istDayStart(addDaysKey(dayKey, 1));
  // Shops with the signed QR on: only ratings that came from their printed QR count, whatever the global ticket rule says.
  // Without a Google listing they also get a lower daily limit (their ratings are harder to check).
  const signed = await Shop.find({ qrSigned: true }).select("_id googlePlaceId").lean();
  const signedIds = new Set(signed.map((s) => String(s._id)));
  const lariIds = new Set(signed.filter((s) => !s.googlePlaceId).map((s) => String(s._id)));
  let rows;
  if (ticketRule) {
    const found = await Rating.aggregate([
      { $match: { verified: true, createdAt: { $gte: from, $lt: to } } },
      { $group: { _id: "$shopId", n: { $sum: 1 } } },
    ]);
    rows = found.map((r) => ({ shopId: r._id, n: r.n }));
  } else {
    const found = await ShopDay.aggregate([
      { $match: { day: dayKey } },
      { $group: { _id: "$shopId", n: { $sum: { $add: ["$happy", "$unhappy"] } } } },
    ]);
    rows = found.map((r) => ({ shopId: r._id, n: r.n })).filter((r) => !signedIds.has(String(r.shopId)));
    if (signedIds.size) {
      const verified = await Rating.aggregate([
        { $match: { shopId: { $in: signed.map((s) => s._id) }, verified: true, createdAt: { $gte: from, $lt: to } } },
        { $group: { _id: "$shopId", n: { $sum: 1 } } },
      ]);
      rows.push(...verified.map((r) => ({ shopId: r._id, n: r.n })));
    }
  }
  const lariCap = lariDailyCap(c.perShopDaily);
  return { ...cappedTotalBy(rows, (id) => (lariIds.has(id) ? lariCap : c.perShopDaily)), raw, ticketRule };
}

/** Counted ratings of the most recent burned days before `dayKey` (the "usual day" a spike is compared with). */
async function recentCounted(dayKey) {
  const rows = await TokenBurn.find({ _id: { $lt: dayKey }, status: { $in: ["confirmed", "sent"] } })
    .sort({ _id: -1 })
    .limit(HOLD_HISTORY_DAYS)
    .select("ratings")
    .lean();
  return rows.map((r) => r.ratings || 0);
}

/**
 * A burn record is keyed by the day only. If a day on or after the first burn day was already
 * recorded on a DIFFERENT network (typically the test network), burning is blocked until the
 * first burn day is moved after it, so a test burn can never stand in for a real one.
 */
export async function otherNetworkClash(c) {
  if (!c.startDay || !c.networkKey) return null;
  await connectDB();
  const last = await TokenBurn.findOne({ network: { $nin: [c.networkKey, null] }, _id: { $gte: c.startDay } }).sort({ _id: -1 }).select("_id network").lean();
  return last ? `Day ${last._id} was already recorded on another network (${last.network}). Set the first burn day after ${last._id} (Token settings).` : null;
}

const HANDLED = ["confirmed", "skipped", "sent"];

/** Days that should be burned now: from the start day (at most 60 days back) up to yesterday, not yet done. Oldest first. */
async function dueDays(c) {
  const yesterday = addDaysKey(istDayKey(new Date()), -1);
  if (!c.startDay || c.startDay > yesterday) return [];
  const window = autoWindowStart(yesterday);
  const from = c.startDay < window ? window : c.startDay;
  const all = dayKeysBetween(from, yesterday);
  const done = await TokenBurn.find({ _id: { $in: all }, status: { $in: [...HANDLED, "held"] } }).select("_id").lean(); // a held day waits for the admin
  const skip = new Set(done.map((d) => d._id));
  return all.filter((d) => !skip.has(d)).slice(0, MAX_CATCH_UP_DAYS);
}

/**
 * Days too old for the nightly job (more than 60 days back) that were never burned or skipped.
 * They are never dropped silently: the admin sees them and burns or skips each one by hand.
 */
export async function missedDays(c) {
  if (!c?.startDay) return { days: [], truncated: false };
  const yesterday = addDaysKey(istDayKey(new Date()), -1);
  const first = missedDayKeys(c.startDay, yesterday);
  if (first.days.length === 0) return first;
  await connectDB();
  const done = await TokenBurn.find({ _id: { $in: first.days }, status: { $in: [...HANDLED, "held"] } }).select("_id").lean(); // held days have their own panel
  return missedDayKeys(c.startDay, yesterday, new Set(done.map((d) => d._id)));
}

/** Admin decision for one missed day: "burn" it now, or "skip" it for good. Only days outside the nightly window. */
export async function resolveMissedDay(dayKey, action) {
  const c = await tokenConfig();
  const yesterday = addDaysKey(istDayKey(new Date()), -1);
  if (!c.startDay || !isOutsideWindow(dayKey, c.startDay, yesterday)) {
    return { day: dayKey, status: "refused", error: `Only a finished day older than ${AUTO_WINDOW_DAYS} days, on or after the first burn day, can be handled here.` };
  }
  if (action === "burn") return burnDay(dayKey, c); // sends the day's real amount; never burns a day twice
  if (action !== "skip") return { day: dayKey, status: "refused", error: "Unknown action." };
  await connectDB();
  const note = "skipped by the admin (older than the automatic window)";
  try {
    await TokenBurn.create({ _id: dayKey, network: c.networkKey, ratings: 0, tokens: 0, status: "skipped", note });
    return { day: dayKey, status: "skipped" };
  } catch (err) {
    if (err?.code !== 11000) throw err;
  }
  // A record exists. Only one that never reached the blockchain can be skipped.
  const done = await TokenBurn.updateOne(
    { _id: dayKey, status: { $in: ["pending", "failed"] }, txHash: { $in: [null, ""] }, nonce: { $in: [null] }, $or: [{ lockUntil: null }, { lockUntil: { $lt: new Date() } }] },
    { $set: { status: "skipped", note, error: null } }
  );
  if (done.modifiedCount) return { day: dayKey, status: "skipped" };
  const doc = await TokenBurn.findById(dayKey).select("status").lean();
  if (doc?.status === "skipped") return { day: dayKey, status: "skipped" }; // already skipped: nothing to do
  if (doc?.status === "confirmed") return { day: dayKey, status: "refused", error: "This day is already burned." };
  return { day: dayKey, status: "refused", error: "This day already has a transaction or is being worked on; it can't be skipped." };
}

/** Days waiting for the admin's OK, oldest first. */
export async function heldDays() {
  await connectDB();
  return TokenBurn.find({ status: "held" }).sort({ _id: 1 }).select("_id ratings rawRatings tokens note").lean();
}

/**
 * The admin's decision on a held day: "approve" (burn it now, optionally for fewer ratings than counted) or
 * "skip" (burn nothing for that day). Only a day that is still held can be decided, and only once.
 */
export async function decideHeldDay(dayKey, action, { ratings } = {}, by = "admin") {
  await connectDB();
  const doc = await TokenBurn.findById(dayKey).lean();
  if (!doc || doc.status !== "held") return { day: dayKey, status: "refused", error: "That day isn't waiting for approval." };
  if (action === "skip") {
    const r = await TokenBurn.updateOne({ _id: dayKey, status: "held" }, { $set: { status: "skipped", tokens: 0, note: `skipped by ${by}: held as unusually big (${doc.ratings} counted ratings)`, error: null } });
    return r.modifiedCount ? { day: dayKey, status: "skipped" } : { day: dayKey, status: "refused", error: "That day was already decided." };
  }
  if (action !== "approve") return { day: dayKey, status: "refused", error: "Unknown action." };
  const c = await tokenConfig();
  if (!c.canBurn) return { day: dayKey, status: "blocked", problems: c.problems };
  let counted = doc.ratings;
  if (ratings != null) {
    const n = Number(ratings);
    if (!Number.isInteger(n) || n < 0 || n > doc.ratings) return { day: dayKey, status: "refused", error: `Enter a whole number from 0 to ${doc.ratings} (you can only lower it).` };
    counted = n;
  }
  const tokens = burnTokens(counted, c.perRating, c.maxPerDay);
  const note = `approved by ${by}${counted !== doc.ratings ? ` at ${counted} of ${doc.ratings} counted ratings` : ""}${doc.note ? ` · was: ${doc.note}` : ""}`.slice(0, 400);
  const r = await TokenBurn.updateOne(
    { _id: dayKey, status: "held" },
    { $set: { status: tokens > 0 ? "pending" : "skipped", ratings: counted, tokens, note, error: null } }
  );
  if (!r.modifiedCount) return { day: dayKey, status: "refused", error: "That day was already decided." };
  if (tokens <= 0) return { day: dayKey, status: "skipped" };
  return burnDay(dayKey, c);
}

const errText = (err) => String(err?.shortMessage || err?.message || err).slice(0, 300);

// Only one burn at a time, across every server instance. Two burns (the nightly job and an admin's
// "Burn this day now") would both read the same next transaction number and one would be lost.
const LEASE_MS = 4 * 60_000;
async function takeBurnLease() {
  const id = randomUUID();
  const now = new Date();
  try {
    const r = await AppSetting.findOneAndUpdate(
      { _id: "burnlock", $or: [{ leaseUntil: null }, { leaseUntil: { $lt: now } }] },
      { $set: { leaseUntil: new Date(now.getTime() + LEASE_MS), leaseId: id } },
      { upsert: true, new: true }
    ).lean();
    return r?.leaseId === id ? id : null;
  } catch (err) {
    if (err?.code === 11000) return null; // the lock exists and has not expired: someone else is burning
    throw err;
  }
}
const releaseBurnLease = (id) => AppSetting.updateOne({ _id: "burnlock", leaseId: id }, { $set: { leaseUntil: null } });

/** Burn one day. Safe to call again for the same day: it never burns twice. Never throws. */
export async function burnDay(dayKey, c) {
  let lease = null;
  try {
    if (!c) c = await tokenConfig();
    if (!c.canBurn) return { day: dayKey, status: "blocked", problems: c.problems };
    await connectDB();
    const clash = await otherNetworkClash(c);
    if (clash) return { day: dayKey, status: "blocked", problems: [clash] };
    lease = await takeBurnLease();
    if (!lease) return { day: dayKey, status: "busy", error: "Another burn is running right now. Try again in a minute." };
    return await burnDayLocked(dayKey, c);
  } catch (err) {
    return { day: dayKey, status: "failed", error: errText(err) };
  } finally {
    if (lease) await releaseBurnLease(lease).catch(() => {});
  }
}

async function burnDayLocked(dayKey, c) {
  const { provider, token } = await chain(c);
  const wallet = await burnWallet(c, provider);
  const now = new Date();

  // 1. Create the day's record once (the day's ratings are final by now).
  let doc = await TokenBurn.findById(dayKey).lean();
  if (!doc) {
    const day = await countedRatingsOnDay(dayKey, c);
    // The ticket rule counted nothing although people did rate: tickets were probably not working that day
    // (secret missing or changed, scan service down), or the raw ratings are already deleted. Don't write
    // a final "no ratings" record; leave the day open so it can be looked at (turn the rule off to count it the old way).
    if (day.ticketRule && day.raw > 0 && day.counted === 0) {
      return { day: dayKey, status: "held", tokens: 0, error: `The scan-ticket rule counted 0 of ${day.raw} ratings for this day, so nothing was recorded. Check Admin → Token → Scan tickets (or turn the rule off to count the old way).` };
    }
    const ratings = day.counted;
    const tokens = burnTokens(ratings, c.perRating, c.maxPerDay);
    // An unusually big day waits for the admin (nothing is sent until they approve it).
    const spike = tokens > 0 ? spikeCheck({ counted: ratings, history: await recentCounted(dayKey), holdMin: c.holdMin, holdRatio: c.holdRatio }) : { hold: false };
    const notes = [];
    if (day.capped > 0) notes.push(`${day.capped} shop${day.capped === 1 ? "" : "s"} hit the daily limit of ${c.perShopDaily} ratings`);
    if (day.ticketRule && day.raw > day.counted) notes.push("only ratings with a valid scan ticket count");
    if (tokens > 0 && tokens < ratings * c.perRating) notes.push(`capped at ${c.maxPerDay} RBT a day`);
    if (spike.hold) notes.unshift(`Held for your OK: ${ratings} counted ratings is far above the usual ${spike.normal}`);
    try {
      await TokenBurn.create({
        _id: dayKey,
        network: c.networkKey,
        ratings,
        rawRatings: day.raw,
        tokens,
        status: tokens > 0 ? (spike.hold ? "held" : "pending") : "skipped",
        note: tokens > 0 ? notes.join(" · ") || undefined : "no ratings",
      });
    } catch (err) {
      if (err?.code !== 11000) throw err; // another run created it at the same moment
    }
    doc = await TokenBurn.findById(dayKey).lean();
  }
  if (["confirmed", "skipped", "sent"].includes(doc.status)) return { day: dayKey, status: doc.status, tokens: doc.tokens };
  if (doc.status === "held") return { day: dayKey, status: "held", tokens: doc.tokens, error: "This day is waiting for your OK (Admin → Token)." };

  // 2. Claim the day for 2 minutes, so two runs never work on it together.
  const claimed = await TokenBurn.findOneAndUpdate(
    { _id: dayKey, status: { $in: ["pending", "failed"] }, $or: [{ lockUntil: null }, { lockUntil: { $lt: now } }] },
    { $set: { lockUntil: new Date(now.getTime() + 2 * 60_000) } },
    { new: true }
  ).lean();
  if (!claimed) return { day: dayKey, status: "busy" };

  const set = (fields) => TokenBurn.updateOne({ _id: dayKey }, { $set: { ...fields, lockUntil: null } });
  let freshNonce = false; // true only when THIS run reserved the number (so nothing can be in flight under it)
  let stage = "prepare";
  try {
    // 3a. An earlier transaction of this day (replaced by a re-send) may have been mined after all.
    for (const h of claimed.prevTxHashes || []) {
      const r = await provider.getTransactionReceipt(h).catch(() => null);
      if (r?.status === 1) {
        await set({ status: "confirmed", txHash: h, blockNumber: r.blockNumber, error: null });
        return { day: dayKey, status: "confirmed", tokens: claimed.tokens, txHash: h };
      }
    }
    // 3. A transaction was already sent for this day: just check on it.
    if (claimed.txHash) {
      const receipt = await provider.getTransactionReceipt(claimed.txHash);
      if (receipt) {
        if (receipt.status === 1) {
          await set({ status: "confirmed", blockNumber: receipt.blockNumber, error: null });
          return { day: dayKey, status: "confirmed", tokens: claimed.tokens, txHash: claimed.txHash };
        }
        // It ran but failed: that transaction number is used up, so start again with a new one.
        await TokenBurn.updateOne({ _id: dayKey }, { $unset: { txHash: 1, nonce: 1 } });
        claimed.txHash = null;
        claimed.nonce = null;
      } else {
        const mined = await provider.getTransactionCount(wallet.address, "latest");
        if (claimed.nonce != null && mined > claimed.nonce) {
          // The node that answered a moment ago may simply have been behind: look at our own transaction once more.
          const again = await provider.getTransactionReceipt(claimed.txHash).catch(() => null);
          if (again?.status === 1) {
            await set({ status: "confirmed", blockNumber: again.blockNumber, error: null });
            return { day: dayKey, status: "confirmed", tokens: claimed.tokens, txHash: claimed.txHash };
          }
          // Its transaction number was used by a transaction we can't see (e.g. replaced): needs a look.
          await set({ status: "sent", note: "transaction number used; check the burn wallet on BscScan" });
          return { day: dayKey, status: "sent" };
        }
        // Still on its way? A transaction the network has dropped (never mined, nobody has it) would block
        // every later day forever. After 30 minutes, if the node doesn't know it and its number is still
        // free, send it again with the SAME number: only one transaction can ever use a number, so this can't burn twice.
        const sentAt = claimed.sentAt || claimed.updatedAt;
        const stale = sentAt && now.getTime() - new Date(sentAt).getTime() > 30 * 60_000;
        const known = stale ? await provider.getTransaction(claimed.txHash).catch(() => undefined) : undefined;
        if (known !== null) {
          await set({});
          return { day: dayKey, status: "waiting", txHash: claimed.txHash };
        }
        // Keep the old hash: if it is mined after all, the next check finds it.
        await TokenBurn.updateOne({ _id: dayKey }, { $unset: { txHash: 1, sentAt: 1 }, $push: { prevTxHashes: claimed.txHash } });
        claimed.txHash = null;
      }
    }

    // 4. Reserve this day's transaction number before sending anything.
    let nonce = claimed.nonce;
    if (nonce == null) {
      nonce = await provider.getTransactionCount(wallet.address, "pending");
      await TokenBurn.updateOne({ _id: dayKey }, { $set: { nonce } });
      freshNonce = true;
    } else if ((await provider.getTransactionCount(wallet.address, "latest")) > nonce) {
      await set({ status: "sent", note: "a transaction with this number was already mined; check BscScan" });
      return { day: dayKey, status: "sent" };
    }
    // Nothing was sent under a number reserved by this very run, so a failure before sending gives it back.
    const giveBackNumber = () => (freshNonce ? TokenBurn.updateOne({ _id: dayKey }, { $unset: { nonce: 1 } }) : null);

    // 5. Burn exactly the day's amount, never more than the pool holds, and never a silent part of it.
    const pool = await token.balanceOf(wallet.address);
    const amount = parseEther(Number(claimed.tokens).toFixed(18)); // toFixed: a tiny number must not print as 3e-7
    if (amount === 0n) {
      await giveBackNumber();
      await set({ status: "skipped", note: "amount too small to burn", error: null });
      return { day: dayKey, status: "skipped", tokens: 0 };
    }
    if (amount > pool) {
      // Not "skipped" and not a partial burn: the day stays failed, so it is burned IN FULL after the pool is topped up.
      const msg = `The burn wallet holds ${Number(formatEther(pool)).toLocaleString("en-IN")} RBT but this day needs ${Number(formatEther(amount)).toLocaleString("en-IN")}. Top it up from the reserve; this day is burned after that.`;
      await giveBackNumber();
      await set({ status: "failed", error: msg });
      return { day: dayKey, status: "failed", error: msg };
    }

    // 6. Send, save the hash at once, then wait for the block.
    stage = "send";
    let tx;
    try {
      tx = await token.connect(wallet).burn(amount, { nonce });
    } catch (err) {
      // These mean the node refused it before broadcasting: nothing is in flight under this number.
      if (["INSUFFICIENT_FUNDS", "CALL_EXCEPTION", "UNPREDICTABLE_GAS_LIMIT", "INVALID_ARGUMENT"].includes(err?.code)) await giveBackNumber();
      throw err;
    }
    await TokenBurn.updateOne({ _id: dayKey }, { $set: { txHash: tx.hash, sentAt: new Date() } });
    const receipt = await tx.wait(1, 90_000);
    if (receipt?.status === 1) {
      await set({ status: "confirmed", blockNumber: receipt.blockNumber, error: null, tokens: Number(formatEther(amount)) });
      return { day: dayKey, status: "confirmed", tokens: Number(formatEther(amount)), txHash: tx.hash };
    }
    await set({ status: "failed", error: "transaction failed on the blockchain" });
    return { day: dayKey, status: "failed" };
  } catch (err) {
    const msg = errText(err);
    // A failure while still preparing (e.g. the node was unreachable) sent nothing: give back a number this run reserved.
    if (stage === "prepare" && freshNonce) await TokenBurn.updateOne({ _id: dayKey }, { $unset: { nonce: 1 } }).catch(() => {});
    await set({ status: "failed", error: msg });
    return { day: dayKey, status: "failed", error: msg };
  }
}

/** The daily job: burn every due day, oldest first. Stops at the first failure. */
export async function runDailyBurns() {
  const c = await tokenConfig();
  if (!c.configured) return { status: "off" };
  if (!c.canBurn) return { status: "blocked", problems: c.problems };
  await connectDB();
  const clash = await otherNetworkClash(c);
  if (clash) return { status: "blocked", problems: [clash] };
  const results = [];
  for (const day of await dueDays(c)) {
    const r = await burnDay(day, c);
    results.push(r);
    if (r.status === "held") continue; // waits for the admin; the other days go on
    if (!["confirmed", "skipped"].includes(r.status)) break;
  }
  return { status: "ok", results };
}

const whole = (wei) => Number(formatEther(wei));

/** How many whole RBT an address holds right now (throws if the chain can't be reached). */
export async function readHolderBalance(c, address) {
  const { token } = await chain(c);
  return whole(await token.balanceOf(address));
}

/** Total supply and symbol straight from the chain (throws if it can't be reached). Used by the public coin page. */
export async function readTokenSupply(c) {
  const { token } = await chain(c);
  const [supply, symbol] = await Promise.all([token.totalSupply().then(whole), token.symbol()]);
  return { supply, symbol };
}

/** Everything the admin Token tab shows. */
export async function getTokenStatus() {
  const c = await tokenConfig();
  await connectDB();
  const burns = await TokenBurn.find().sort({ _id: -1 }).limit(60).lean();
  const base = { config: c, burns, chain: null, error: null, missed: await missedDays(c) };
  const clash = await otherNetworkClash(c);
  if (clash) {
    c.problems.push(clash);
    c.canBurn = false;
  }
  if (!c.configured) return base;
  try {
    const { provider, token } = await chain(c);
    const burnAddr = c.hasBurnKey ? (await burnWallet(c, provider)).address : null;
    const { Contract } = await import("ethers");
    const vesting = c.vesting ? new Contract(c.vesting, VESTING_ABI, provider) : null;
    const bal = (a) => (a ? token.balanceOf(a).then(whole) : null);
    const [supply, symbol, vestBal, liqBal, pairBal, reserveBal, burnBal, burnGas, released, releasable, start, duration, cliff, beneficiary] = await Promise.all([
      token.totalSupply().then(whole),
      token.symbol(),
      bal(c.vesting),
      bal(c.liquidity),
      bal(c.pair),
      bal(c.reserve),
      bal(burnAddr),
      burnAddr ? provider.getBalance(burnAddr).then(whole) : null,
      vesting ? vesting.released(c.token).then(whole) : null,
      vesting ? vesting.releasable(c.token).then(whole) : null,
      vesting ? vesting.start().then(Number) : null,
      vesting ? vesting.duration().then(Number) : null,
      vesting ? vesting.cliff().then(Number) : null,
      vesting ? vesting.owner() : null,
    ]);
    // The team wallet (the lock's beneficiary) and how much of the 50% was free at launch.
    const [teamFree, unlockedAtLaunch] = await Promise.all([
      beneficiary ? token.balanceOf(beneficiary).then(whole) : null,
      token.teamUnlockedAtLaunch().then(whole).catch(() => null),
    ]);
    base.chain = {
      symbol,
      supply,
      burned: INITIAL_SUPPLY - supply,
      burnWallet: burnAddr,
      burnPool: burnBal,
      reserve: reserveBal,
      burnGasBnb: burnGas,
      lowGas: burnGas != null && burnGas < LOW_GAS_BNB,
      liquidity: liqBal,
      pair: pairBal,
      vesting: vesting
        ? { locked: vestBal, released, releasable, start, end: start + duration, cliff, beneficiary, teamFree, unlockedAtLaunch }
        : null,
    };
  } catch (err) {
    base.error = String(err?.shortMessage || err?.message || err).slice(0, 300);
  }
  return base;
}
