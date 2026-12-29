import { attentionRows } from "@/lib/dealsAttention";
import { attentionView, FLAG_LABEL } from "@/lib/dealsAttentionCore";
import { bad } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Another chip, search word or page of the "Needs attention" list: ?only=<flag>&q=&page=&since=<when the open screen's list was read>. */
export async function GET(req) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const sp = new URL(req.url).searchParams;
  const only = sp.get("only") || "any";
  if (only !== "any" && !Object.hasOwn(FLAG_LABEL, only)) return bad("Unknown filter");
  const view = attentionView(await attentionRows({ since: Number(sp.get("since")) || 0 }), { only, q: (sp.get("q") || "").slice(0, 80), page: sp.get("page") });
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}
