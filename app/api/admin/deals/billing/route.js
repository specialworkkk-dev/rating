import { isMonthKey } from "@/lib/dealsBillingCore";
import { monthReport, reportCsv } from "@/lib/dealsBillingReport";
import { istToday } from "@/lib/dealsCore";
import { asMade } from "@/lib/fileStream";
import { requireApiPerm } from "@/lib/session";

export const maxDuration = 60;

/** The month's bill as a spreadsheet, every shop in it. ?month=YYYY-MM (default this month). ?detail=1 gives one line per product instead of per shop. */
export async function GET(req) {
  const { error } = await requireApiPerm("deals_billing");
  if (error) return error;
  const url = new URL(req.url);
  const month = isMonthKey(url.searchParams.get("month")) ? url.searchParams.get("month") : istToday().slice(0, 7);
  const detail = url.searchParams.get("detail") === "1";
  return new Response(asMade(reportCsv(await monthReport(month), detail)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nearby-deals-${detail ? "products-" : ""}${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
