import { clearNearbyCache } from "@/lib/deals";
import { bad, readJson } from "@/lib/http";
import { getEconomy, setEconomy } from "@/lib/economy";
import { memLimit } from "@/lib/memLimit";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Economy mode today: { on, why, auto, manual, percent }. */
export async function GET() {
  const { error } = await requireApiPerm("services");
  if (error) return error;
  return Response.json(await getEconomy());
}

/** The admin's two switches for economy mode: { auto?: boolean, manual?: boolean }. Both are off until the admin turns them on. */
export async function PUT(req) {
  const { user, error } = await requireApiPerm("services");
  if (error) return error;
  const rl = memLimit(`economy:${user.email}`, { limit: 30, windowMs: 3_600_000 });
  if (!rl.ok) return bad("Too many changes. Try again later.", 429);
  const body = await readJson(req);
  const patch = {};
  if (typeof body.auto === "boolean") patch.auto = body.auto;
  if (typeof body.manual === "boolean") patch.manual = body.manual;
  if (!Object.keys(patch).length) return bad("Nothing to change");
  await setEconomy(patch, user.email);
  clearNearbyCache(); // the saved home page tells the phones whether it is on
  return Response.json(await getEconomy());
}
