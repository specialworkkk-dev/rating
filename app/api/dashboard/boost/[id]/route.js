import { connectDB } from "@/lib/db";
import { cancelByOwner, loadBoostShop, ownerBoostView } from "@/lib/boost";
import { requireShopOwner } from "@/lib/dealsAccess";
import { bad } from "@/lib/http";

export const dynamic = "force-dynamic";

/** The owner takes back a request that isn't paid yet. */
export async function DELETE(_req, { params }) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  const { id } = await params;
  await connectDB();
  const shop = await loadBoostShop(user.shopId);
  if (!shop?.boostOn) return bad("Not found", 404);
  const r = await cancelByOwner(shop, id);
  if (r.error) return Response.json({ error: r.error, code: r.code }, { status: r.status || 400 });
  return Response.json({ ok: true, ...(await ownerBoostView(shop)) });
}
