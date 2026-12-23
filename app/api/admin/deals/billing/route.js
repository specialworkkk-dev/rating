import { describe, csvCell, isMonthKey } from "@/lib/dealsBillingCore";
import { monthReport } from "@/lib/dealsBillingReport";
import { istToday } from "@/lib/dealsCore";
import { requireApiPerm } from "@/lib/session";

/** The month's bill as a spreadsheet. ?month=YYYY-MM (default this month). ?detail=1 gives one line per product instead of per shop. */
export async function GET(req) {
  const { error } = await requireApiPerm("deals_billing");
  if (error) return error;
  const url = new URL(req.url);
  const month = isMonthKey(url.searchParams.get("month")) ? url.searchParams.get("month") : istToday().slice(0, 7);
  const detail = url.searchParams.get("detail") === "1";
  const r = await monthReport(month);
  const rs = (paise) => (paise / 100).toFixed(2);
  const lines = detail
    ? [["Month", "Shop", "Product", "Listed on", "Last day", "Days charged", "Price per day (₹)", "Amount (₹)"], ...r.rows.flatMap((row) => row.items.map((i) => [month, row.name, i.name, i.from, i.to, i.days, i.price.toFixed(2), rs(Math.round(i.price * 100) * i.days)]))]
    : [["Month", "Shop", "Products", "Product-days", "How it adds up", "Amount (₹)"], ...r.rows.map((row) => [month, row.name, row.products, row.days, describe(row), rs(row.paise)]), ["", "Total", r.total.products, r.total.days, "", rs(r.total.paise)], ...r.flat.map((f) => [month, f.name, "", "", `Fixed monthly price, next payment due ${f.due || "not set"}`, rs(Math.round(f.fee * 100))])];
  const body = `\uFEFF${lines.map((l) => l.map(csvCell).join(",")).join("\r\n")}\r\n`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nearby-deals-${detail ? "products-" : ""}${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
