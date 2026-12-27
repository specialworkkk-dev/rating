import { connectDB } from "@/lib/db";
import { createBoost, loadBoostShop, ownerBoostView } from "@/lib/boost";
import { requireShopOwner } from "@/lib/dealsAccess";
import { bad, readJson } from "@/lib/http";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

/** The owner's Boost page: whether it is open to them, what can be bought, and their bookings with figures. (The admin decides which shops have it.) */
export async function GET() {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  await connectDB();
  const shop = await loadBoostShop(user.shopId);
  if (!shop) return bad("Shop not found", 404);
  if (!shop.boostOn) return bad("Not found", 404); // a shop without the page looks like any other missing page
  return Response.json(await ownerBoostView(shop), { headers: { "cache-control": "no-store" } });
}

/** The owner asks for a boost. Body: { type, areaId, days, startsOn, image?, useFree?, note? }. */
export async function POST(req) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  await connectDB();
  const shop = await loadBoostShop(user.shopId);
  if (!shop) return bad("Shop not found", 404);
  if (!shop.boostOn) return bad("Not found", 404);
  const rl = await rateLimit(`boostnew:${shop._id}`, { limit: 20, windowMs: HOUR, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const r = await createBoost(shop, await readJson(req));
  if (r.error) return Response.json({ error: r.error, code: r.code }, { status: r.status || 400 });
  return Response.json({ ok: true, id: r.id, ...(await ownerBoostView(await loadBoostShop(user.shopId))) });
}
