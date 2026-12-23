import AdminDeals from "@/components/AdminDeals";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { getDealsSettings } from "@/lib/dealsSettings";
import { ownerDeal, tapTotals } from "@/lib/deals";
import { requirePageRole } from "@/lib/session";
import Deal from "@/models/Deal";
import DealsAccess from "@/models/DealsAccess";
import { pauseReason } from "@/lib/shop";
import Shop from "@/models/Shop";

export const metadata = { title: "Deals · Admin · Review Booster" };
export const dynamic = "force-dynamic";

export default async function AdminDealsPage() {
  await requirePageRole("admin");
  await connectDB();
  const now = new Date();
  const [shops, live, t7, t30, tAll, accessDocs, shared] = await Promise.all([
    Shop.find().select("name slug status trialEndsAt paidUntil googlePlaceId dealsLimit dealsMaxDays dealsPrice dealsLocation.area dealsLocation.lat").sort({ name: 1 }).limit(1000).lean(),
    Deal.find({ endsAt: { $gte: now } }).sort({ createdAt: -1 }).limit(2000).lean(),
    tapTotals(istToday(new Date(now.getTime() - 6 * 86400e3))),
    tapTotals(istToday(new Date(now.getTime() - 29 * 86400e3))),
    tapTotals(null),
    DealsAccess.find().select("on hash setAt").lean(),
    getDealsSettings(),
  ]);
  const access = Object.fromEntries(accessDocs.map((a) => [String(a._id), { on: Boolean(a.on), hasPassword: Boolean(a.hash), setAt: a.setAt ? a.setAt.toISOString() : null }]));
  const byShop = {};
  for (const d of live) (byShop[String(d.shopId)] ||= []).push(ownerDeal(d));
  const zero = { open: 0, directions: 0, call: 0 };
  const rows = shops.map((s) => {
    const id = String(s._id);
    return {
      id,
      name: s.name,
      slug: s.slug,
      status: s.status,
      off: pauseReason(s, now), // null while the shop is live; otherwise why it is off (paused / trial_ended / payment_due)
      limit: s.dealsLimit || 0,
      maxDays: s.dealsMaxDays ?? null,
      price: s.dealsPrice ?? null,
      area: s.dealsLocation?.area || "",
      hasLocation: Number.isFinite(s.dealsLocation?.lat),
      access: access[id] || { on: false, hasPassword: false, setAt: null },
      hasGoogle: Boolean(s.googlePlaceId),
      deals: byShop[id] || [],
      taps: { 7: t7[id] || zero, 30: t30[id] || zero, all: tAll[id] || zero },
    };
  });
  // The app can show a saved copy of this page first and then bring fresh data; a new key makes the table start from the fresh data.
  const key = `${shared.maxDays}|${shared.price}|` + rows.map((r) => `${r.id}:${r.limit}:${r.maxDays}:${r.price}:${r.deals.map((d) => d.id + d.hidden).join()}:${r.off}:${r.access.on}${r.access.setAt}:${Object.values(r.taps).map((t) => t.open + t.directions + t.call).join()}`).join("|");
  return <AdminDeals key={key} rows={rows} shared={{ maxDays: shared.maxDays, price: shared.price }} />;
}
