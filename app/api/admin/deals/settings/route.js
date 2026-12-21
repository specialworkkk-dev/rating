import { cleanDealsDays, cleanDealsPrice, PRICE_MAX } from "@/lib/dealsBillingCore";
import { DEAL_MAX_DAYS } from "@/lib/dealsCore";
import { saveDealsSettings } from "@/lib/dealsSettings";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";

/** The rules shared by all shops. Body: { maxDays, price } (blank = the default: 60 days, free). Applies to products listed after the change. */
export async function PUT(req) {
  const { user, error } = await requireApiRole("admin");
  if (error) return error;
  const body = await readJson(req);
  const maxDays = cleanDealsDays(body.maxDays);
  const price = cleanDealsPrice(body.price);
  if (maxDays === undefined) return bad(`Days is a whole number from 1 to ${DEAL_MAX_DAYS}`);
  if (price === undefined) return bad(`The price is from ₹0 to ₹${PRICE_MAX} per product per day`);
  await saveDealsSettings({ maxDays, price }, user.email || "admin");
  return Response.json({ ok: true, maxDays, price });
}
