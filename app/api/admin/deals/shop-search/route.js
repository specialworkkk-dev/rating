import { bad } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";
import { searchShops } from "@/lib/shopSearch";
import { SCREENS } from "@/lib/shopSearchCore";

export const dynamic = "force-dynamic";

/** The shop search boxes of the admin's Deals screens: ?for=share|ads|building|pin|boost&q=<name or area>. Each screen has its own permission, shops and fields. */
export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  const screen = sp.get("for") || "";
  if (!Object.hasOwn(SCREENS, screen)) return bad("Unknown screen");
  const { error } = await requireApiPerm(SCREENS[screen].perm);
  if (error) return error;
  return Response.json(await searchShops(screen, sp.get("q")), { headers: { "Cache-Control": "no-store" } });
}
