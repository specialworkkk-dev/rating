import { getEconomy } from "@/lib/economy";
import { getGuideFlags } from "@/lib/nearbyGuide";

/** Whether the admin has switched the walk preview on: { walk }. Asked once when a customer first opens a product; kept a minute by the network. */
export async function GET() {
  const [flags, eco] = await Promise.all([getGuideFlags(), getEconomy()]);
  return Response.json({ ...flags, eco: eco.on }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=60" } });
}
