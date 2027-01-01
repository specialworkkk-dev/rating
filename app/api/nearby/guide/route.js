import { getEconomy } from "@/lib/economy";
import { getOpts } from "@/lib/nearbyOpts";
import { optsAsked } from "@/lib/nearbyOptsCore";

/** Whether the admin has switched on the walk preview and "Something is wrong": { walk, report, at }. Asked once when a customer first opens a product; kept a minute by the network, by address (?o=, see optsParam). */
export async function GET(req) {
  const [{ walk, report, at }, eco] = await Promise.all([getOpts({ atLeast: optsAsked(new URL(req.url).searchParams) }), getEconomy()]);
  return Response.json({ walk, report, at, eco: eco.on }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=60" } });
}
