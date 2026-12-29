// The limits of the Nearby Deals app at work (the numbers are in lib/crowdLimitCore.js).
import { ASK, DAY, DAY_MS, freeOf, isShared, STORE } from "@/lib/crowdLimitCore";
import { memLimit } from "@/lib/memLimit";
import { DEVICE_RE } from "@/lib/nearbyEventsCore";
import { getClientIp, hashIp, ipGroup, rateLimit } from "@/lib/rateLimit";

/** The network a request comes from: { key (a keyed hash, never the address), shared }. */
export function networkOf(req) {
  const group = ipGroup(getClientIp(req));
  return { key: hashIp(group), shared: isShared(group, req.headers.get("x-vercel-ip-country") || "") };
}

/** The phone's own random id, when it is a real one. */
export const phoneId = (d) => (typeof d === "string" && DEVICE_RE.test(d) ? d : null);

/**
 * May this phone ask for this now? No database work. Returns { ok, retryAfter }.
 * A phone that gives no id shares one allowance with the others on its network that give none. A phone over its own limit does not use up its network's.
 */
export function mayAsk(what, net, d = null) {
  const { one, many, windowMs, open } = ASK[what];
  const id = phoneId(d);
  if (net.shared && !open) {
    const own = memLimit(`${what}:${net.key}:${id || "-"}`, { limit: one, windowMs, bucket: "phone" });
    if (!own.ok) return own;
  }
  return memLimit(`${what}:${net.key}`, { limit: net.shared ? many : one, windowMs, bucket: "net" });
}

/** May this phone (and its network) store one more of these now? The network's total is kept in the database, so it holds on every server. Returns { ok, retryAfter }. */
export async function mayStore(what, net, d) {
  const { one, many, windowMs } = STORE[what];
  if (net.shared) {
    const own = memLimit(`${what}:${net.key}:${phoneId(d) || "-"}`, { limit: one, windowMs, bucket: "phone" });
    if (!own.ok) return own;
  }
  return rateLimit(`${what}:${net.key}`, { limit: net.shared ? many : one, windowMs });
}

/** May this network add one more count to this thing today? Only when it adds unusually many does it cost a database write. */
export async function mayCount(what, net, thing) {
  const limit = net.shared ? DAY[what].many : DAY[what].one;
  const key = `day-${what}:${net.key}:${thing}`;
  if (memLimit(key, { limit: freeOf(limit), windowMs: DAY_MS, bucket: "day" }).ok) return true;
  return (await rateLimit(key, { limit, windowMs: DAY_MS })).ok;
}
