import { overdueCsv, overdueWorkbook } from "@/lib/dealsOverdueCore";
import { overdueShops } from "@/lib/dealsOverdue";
import { inPieces } from "@/lib/fileStream";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The overdue payments list as a file. ?format=xlsx (Excel, default) or ?format=csv. */
export async function GET(req) {
  const { user, error } = await requireApiPerm("deals_billing");
  if (error) return error;
  const rl = await rateLimit(`overdueexport:${user.email}`, { limit: 60, windowMs: HOUR, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const csv = new URL(req.url).searchParams.get("format") === "csv";
  const { today, rows } = await overdueShops();
  const headers = { "cache-control": "no-store", "content-disposition": `attachment; filename="overdue-payments-${today}.${csv ? "csv" : "xlsx"}"` };
  if (csv) return new Response(inPieces(overdueCsv(rows)), { headers: { ...headers, "content-type": "text/csv; charset=utf-8" } });
  return new Response(inPieces(overdueWorkbook(rows)), { headers: { ...headers, "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
}
