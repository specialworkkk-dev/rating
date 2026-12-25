import mongoose from "mongoose";
import { csvFile, fileSlug } from "@/lib/csvCore";
import { bad } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";
import { productHistory, trendingFull } from "@/lib/trending";
import { goingRows, productRows, rankedRows } from "@/lib/trendingExportCore";
import { cleanMinLive, cleanWindow } from "@/lib/trendingCore";
import { goingExport } from "@/lib/trendingGoing";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const stamp = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * The Trending page as spreadsheet files (CSV: opens in Excel and Google Sheets). Only counts, nobody is identified.
 *   ?kind=product&id=<product id>&days=7|30|90          one product, day by day
 *   ?kind=all&days=&min=&removed=0|1                    the whole ranked list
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
  if (kind === "product") {
    const id = sp.get("id") || "";
    if (!mongoose.isValidObjectId(id)) return bad("Invalid product id");
    const h = await productHistory(id, { days, now });
    if (!h) return bad("Nothing is known about that product", 404);
    rows = productRows(h.product, h.keys, h.byDay, meta);
    name = `trending-${fileSlug(h.product.name, "product")}-${days}d`;
  } else if (kind === "all") {
    const r = await trendingFull({ days, minLive: cleanMinLive(sp.get("min")), removed: sp.get("removed") !== "0", now });
    rows = rankedRows({ ...r.list, keys: r.keys, minLive: r.minLive, removed: sp.get("removed") !== "0" }, meta);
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
