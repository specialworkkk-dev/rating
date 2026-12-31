import mongoose from "mongoose";
import { csvFile, fileSlug } from "@/lib/csvCore";
import { bad } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";
import { groupHistory, productHistory, trendingFull } from "@/lib/trending";
import { goingRows, groupRows, productRows, rankedRows } from "@/lib/trendingExportCore";
import { cleanArea, cleanMinLive, cleanWindow } from "@/lib/trendingCore";
import { goingExport } from "@/lib/trendingGoing";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const stamp = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * The Trending page as spreadsheet files (CSV: opens in Excel and Google Sheets). Only counts, nobody is identified.
 *   ?kind=product&key=<product>&days=7|30|90&removed=&area=   one product, all its shops together, day by day
 *   ?kind=product&id=<listing id>&days=                  one listing of one shop, day by day
 *   ?kind=groups&days=&min=&removed=0|1&area=            every product, one line each
 *   ?kind=all&days=&min=&removed=0|1&area=               every listing of every shop, with the product it counts as
 *   ?kind=going&days=                                   customers going to shops: per day and per shop
 */
export async function GET(req) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const sp = new URL(req.url).searchParams;
  const kind = sp.get("kind");
  const days = cleanWindow(sp.get("days"));
  const now = new Date();
  const meta = { by: user.name || user.email || "", at: stamp.format(now) };
  let rows;
  let name;
  const removed = sp.get("removed") !== "0";
  const area = cleanArea(sp.get("area"));
  if (kind === "product" && sp.has("key")) {
    const h = await groupHistory(sp.get("key").slice(0, 300), { days, removed, area, now });
    if (!h) return bad("That product has no listing in this period any more. Refresh the page.", 404);
    const g = h.line;
    const days1 = h.items.flatMap((p) => [p.from, p.to]).filter(Boolean).sort();
    rows = productRows({ name: g.name, shops: true, shopName: g.shops, area: h.area?.label || "All areas", names: g.names.slice(0, 20).map((n) => n.name).join("; "), status: `${g.live} of ${g.listings} listings live`, from: days1[0], to: days1.at(-1) }, h.keys, h.byDay, meta);
    name = `trending-${fileSlug(g.name, "product")}-${days}d`;
  } else if (kind === "product") {
    const id = sp.get("id") || "";
    if (!mongoose.isValidObjectId(id)) return bad("Invalid product id");
    const h = await productHistory(id, { days, now });
    if (!h) return bad("Nothing is known about that product", 404);
    rows = productRows(h.product, h.keys, h.byDay, meta);
    name = `trending-${fileSlug(h.product.name, "product")}-${days}d`;
  } else if (kind === "all") {
    const r = await trendingFull({ days, minLive: cleanMinLive(sp.get("min")), removed, area, now });
    rows = rankedRows({ ...r.each, area: r.area?.label, keys: r.keys, minLive: r.minLive, removed }, meta);
    name = `trending-each-listing-${days}d`;
  } else if (kind === "groups") {
    const r = await trendingFull({ days, minLive: cleanMinLive(sp.get("min")), removed, area, now });
    rows = groupRows({ ...r.list, area: r.area?.label, keys: r.keys, minLive: r.minLive, removed }, meta);
    name = `trending-all-products-${days}d`;
  } else if (kind === "going") {
    const g = await goingExport({ days, now });
    rows = goingRows(g, meta);
    name = `customers-going-to-shops-${days}d`;
  } else {
    return bad("Choose product, all or going");
  }
  return new Response(csvFile(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
