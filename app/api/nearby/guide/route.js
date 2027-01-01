import { getEconomy } from "@/lib/economy";
import { getGuideFlags } from "@/lib/nearbyGuide";
import { getOpts } from "@/lib/nearbyOpts";

/** Whether the admin has switched on the walk preview and "Something is wrong": { walk, report }. Asked once when a customer first opens a product; kept a minute by the network. */
export async function GET() {
  const [flags, eco, { report }] = await Promise.all([getGuideFlags(), getEconomy(), getOpts()]);
  return Response.json({ ...flags, report, eco: eco.on }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=60" } });
}
