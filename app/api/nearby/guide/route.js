import { getEconomy } from "@/lib/economy";
import { getGuideFlags } from "@/lib/nearbyGuide";

/** Which walking helps the admin has switched on: { walk, compass }. Asked once when a customer first opens a product; kept a minute by the network. */
export async function GET() {
  const [flags, eco] = await Promise.all([getGuideFlags(), getEconomy()]);
  return Response.json({ ...flags, eco: eco.on }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=60" } });
}
