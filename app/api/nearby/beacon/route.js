import { applyAd, applyNotes, applyReact, applyTap, applyVisit } from "@/lib/nearbyEvents";
import { parseBeacon } from "@/lib/nearbyEventsCore";
import { readJson } from "@/lib/http";
import { memLimit } from "@/lib/memLimit";
import { getClientIp, hashIp, HOUR, ipGroup, tooMany } from "@/lib/rateLimit";

/**
 * The Nearby Deals app's counts for one visit in ONE request. Body: { d, e: [["v"], ["t", slug, kind], ["r", id, kind], ["a", id, kind], ["n", code]] }.
 * Every count follows exactly the same rules as its own endpoint (once per person per day, per-network limits); events that are not
 * valid or are over a limit are skipped quietly. Answer: { ok, n } (how many were counted).
 */
export async function POST(req) {
  const ip = hashIp(ipGroup(getClientIp(req)));
  const rl = memLimit(`nearbybeacon:${ip}`, { limit: 300, windowMs: HOUR }); // quick guard, no database write
  if (!rl.ok) return tooMany(rl.retryAfter);
  const { d, events } = parseBeacon(await readJson(req));
  const run = (e) => {
    if (e[0] === "v") return d ? applyVisit({ ip, d }) : null;
    if (e[0] === "t") return applyTap({ ip, slug: e[1], kind: e[2], d });
    if (e[0] === "r") return applyReact({ ip, id: e[1], kind: e[2], d });
    return applyAd({ ip, id: e[1], kind: e[2], d });
  };
  const codes = events.filter((e) => e[0] === "n").map((e) => e[1]); // added to the day's totals together, without the phone's id
  const results = await Promise.allSettled([...events.filter((e) => e[0] !== "n").map(run), ...(codes.length ? [applyNotes({ ip, codes })] : [])]);
  // A database hiccup on any count is reported as a failure so the app keeps the batch and tries again later (counts are once a day, so a repeat is harmless).
  if (results.some((r) => r.status === "rejected")) return Response.json({ error: "Try again" }, { status: 503 });
  return Response.json({ ok: true, n: results.filter((r) => r.status === "fulfilled" && r.value?.counted).length });
}
