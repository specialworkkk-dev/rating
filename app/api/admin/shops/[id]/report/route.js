import mongoose from "mongoose";
import { bad } from "@/lib/http";
import { can } from "@/lib/permissions";
import { requireApiPerm } from "@/lib/session";
import { loadShopReport } from "@/lib/shopReport";
import { reportCsv, reportSheets } from "@/lib/shopReportCore";
import { buildWorkbook } from "@/lib/xlsx";
import Shop from "@/models/Shop";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The closing report of one shop: ratings analysis, feedback, offers, Nearby Deals and plan, as Excel (all sheets) or CSV (all sheets in one file).
 * ?format=xlsx (default) | csv. The admin downloads it before deleting the shop; making it is what unlocks the delete button.
 * Customers' names, phone numbers and messages are included only for someone who may download customer details ("exports").
 */
export async function GET(req, { params }) {
  const { user, error } = await requireApiPerm("delete", "exports");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const url = new URL(req.url);
  const csv = url.searchParams.get("format") === "csv";

  const data = await loadShopReport(id, { withFeedback: can(user, "exports"), site: url.origin });
  if (!data) return bad("Shop not found", 404);
  const now = new Date();
  const sheets = reportSheets(data, { now, by: user.name || user.email || "" });
  const body = csv ? reportCsv(sheets) : buildWorkbook(sheets);
  await Shop.updateOne({ _id: id }, { $set: { closingReportAt: now } }, { timestamps: false }); // the delete button needs a report made in the last hours

  const day = new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  return new Response(body, {
    headers: {
      "Content-Type": csv ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${data.shop.slug}-closing-report-${day}.${csv ? "csv" : "xlsx"}"`,
      "Cache-Control": "no-store",
    },
  });
}
