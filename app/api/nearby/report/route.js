import { mayStore, networkOf } from "@/lib/crowdLimit";
import { bad, readJson } from "@/lib/http";
import { getOpts } from "@/lib/nearbyOpts";
import { tooMany } from "@/lib/rateLimit";
import { cleanReport } from "@/lib/reportCore";
import { saveReport } from "@/lib/reports";

/**
 * "Something is wrong": a customer says a price or place is wrong, the shop is closed, or the product is not there. Body: { slug, kind, deal, d }.
 * Counted once per phone per day for the same thing. Only the count is kept, never who said it. The admin reads it in Deals → Customer reports.
 */
export async function POST(req) {
  const body = await readJson(req);
  if (!(await getOpts()).report) return bad("This is switched off", 410);
  const report = cleanReport(body);
  if (!report) return bad("Invalid");
  const net = networkOf(req);
  const rl = await mayStore("report", net, body.d);
  if (!rl.ok) return tooMany(rl.retryAfter);
  return Response.json({ ok: true, counted: await saveReport(report, net, body.d) });
}
