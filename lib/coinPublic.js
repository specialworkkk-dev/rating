// Shared bits of the public RBT coin API: CORS for the one saved origin, the
// 60-second caches, and request checks. Never logs names or IPs.
import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { hashIp } from "@/lib/rateLimit";
import { getPublicPosts } from "@/lib/coinPosts";
import { milestonesForPublic } from "@/lib/coinMilestones";
import { explorerTx, INITIAL_SUPPLY, NETWORKS, readTokenSupply, tokenConfig } from "@/lib/token";
import TokenBurn from "@/models/TokenBurn";

export const DEVICE_RE = /^[A-Za-z0-9_-]{16,64}$/;

/** One visitor = one device, wherever it connects from (wifi, mobile data). The network address is only used for rate limits. */
export const deviceKey = (device) => hashIp(`coin-device|${device}`);

/** CORS headers: the allow header is sent only when the caller IS the saved coin-site origin (never "*"). */
export function corsHeaders(req, settings, methods) {
  const h = { Vary: "Origin", "Access-Control-Allow-Methods": methods, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600" };
  const origin = req.headers.get("origin");
  if (settings.origin && origin === settings.origin) h["Access-Control-Allow-Origin"] = settings.origin;
  return h;
}

export function json(body, status, headers) {
  return Response.json(body, { status, headers });
}

export function preflight(req, settings, methods) {
  return new Response(null, { status: 204, headers: corsHeaders(req, settings, methods) });
}

// Last 14 confirmed burns. Plain database read, cached for 60 s.
const cachedBurns = unstable_cache(
  async (networkKey) => {
    await connectDB();
    const rows = await TokenBurn.find({ status: "confirmed", $or: [{ network: networkKey }, { network: null }] }).sort({ _id: -1 }).limit(14).select("ratings tokens txHash network").lean();
    return rows.map((r) => ({ day: r._id, ratings: r.ratings || 0, tokens: r.tokens || 0, txHash: r.txHash || null, network: r.network || null }));
  },
  ["coin-public-burns-v1"],
  { revalidate: 60 }
);

// The chain read. If it throws, unstable_cache stores nothing, so a failure is never cached.
const cachedSupply = unstable_cache(
  async (networkKey, token, rpc) => readTokenSupply({ network: NETWORKS[networkKey], rpc, token }),
  ["coin-public-supply-v1"],
  { revalidate: 60 }
);

/** What GET /api/public/coin returns (settings.enabled is already true). */
export async function coinSnapshot(settings) {
  const c = await tokenConfig();
  const legalFine = !c.network?.real || c.legalOk;
  let supplyRead = null;
  if (c.configured && c.rpc) {
    try {
      supplyRead = await cachedSupply(c.networkKey, c.token, c.rpc);
    } catch (err) {
      console.error("[coin] chain read failed:", String(err?.shortMessage || err?.message || err).slice(0, 120));
    }
  }
  let rows = [];
  try {
    rows = await cachedBurns(c.networkKey || "none");
  } catch (err) {
    console.error("[coin] burn history failed:", String(err?.message || err).slice(0, 120));
  }
  let extras = { banner: null, posts: [] };
  try {
    extras = await getPublicPosts();
  } catch (err) {
    console.error("[coin] posts failed:", String(err?.message || err).slice(0, 120));
  }
  const milestones = await milestonesForPublic(settings); // null unless the admin switched milestones on
  const launched = Boolean(c.configured && supplyRead && legalFine);
  const out = {
    enabled: true,
    launched,
    symbol: "RBT",
    network: c.networkKey,
    telegramUrl: settings.telegramUrl || null,
    burns: rows
      .filter((r) => !r.network || r.network === c.networkKey)
      .map((r) => ({ day: r.day, ratings: r.ratings, tokens: r.tokens, txUrl: explorerTx(c, r.txHash) })),
    banner: extras.banner,
    posts: extras.posts,
    ...(milestones ? { milestones } : {}),
    updatedAt: new Date().toISOString(),
  };
  if (launched) {
    if (c.network?.explorer && c.token) out.contractUrl = `${c.network.explorer}/token/${c.token}`;
    out.supply = supplyRead.supply;
    out.burned = INITIAL_SUPPLY - supplyRead.supply;
    out.burnedPct = (out.burned / INITIAL_SUPPLY) * 100;
  }
  return out;
}
