import AdminDeals from "@/components/AdminDeals";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { getDealsSettings } from "@/lib/dealsSettings";
import { shopReactionTotals } from "@/lib/dealReactions";
import { ownerDeal, tapTotals } from "@/lib/deals";
import { requirePagePerm } from "@/lib/session";
import Deal from "@/models/Deal";
import DealsAccess from "@/models/DealsAccess";
import { pauseReason } from "@/lib/shop";
import Shop from "@/models/Shop";

export const metadata = { title: "Deals · Admin · Review Booster" };
export const dynamic = "force-dynamic";

export default async function AdminDealsPage() {
  const me = await requirePagePerm("deals");
  await connectDB();
  const now = new Date();
  const [shops, live, t7, t30, tAll, accessDocs, shared, reacts] = await Promise.all([
    // (the last of these, `reacts`, is the likes / shares / clicks of each shop's products)
    Shop.find().select("name slug status trialEndsAt paidUntil googlePlaceId qrSigned dealsLimit dealsMaxDays dealsPrice dealsLocation.area dealsLocation.lat dealsLocation.lng dealsLocation.address").sort({ name: 1 }).limit(1000).lean(),
    Deal.find({ endsAt: { $gte: now } }).sort({ createdAt: -1 }).limit(2000).lean(),
    tapTotals(istToday(new Date(now.getTime() - 6 * 86400e3))),
    tapTotals(istToday(new Date(now.getTime() - 29 * 86400e3))),
    tapTotals(null),
    DealsAccess.find().select("on hash setAt qrPage showCount showMessages").lean(),
    getDealsSettings(),
    shopReactionTotals(),
  ]);
  const access = Object.fromEntries(accessDocs.map((a) => [String(a._id), { on: Boolean(a.on), hasPassword: Boolean(a.hash), setAt: a.setAt ? a.setAt.toISOString() : null, qrPage: Boolean(a.qrPage), showCount: Boolean(a.showCount), showMessages: Boolean(a.showMessages) }]));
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
      loc: Number.isFinite(s.dealsLocation?.lat) ? { lat: s.dealsLocation.lat, lng: s.dealsLocation.lng, area: s.dealsLocation.area || "", address: s.dealsLocation.address || "" } : null,
      qrSigned: Boolean(s.qrSigned),
      access: access[id] || { on: false, hasPassword: false, setAt: null, qrPage: false, showCount: false, showMessages: false },
      hasGoogle: Boolean(s.googlePlaceId),
      deals: byShop[id] || [],
      reacts: reacts[id] || { likes: 0, shares: 0, clicks: 0 },
      taps: { 7: t7[id] || zero, 30: t30[id] || zero, all: tAll[id] || zero },
    };
  });
  // The app can show a saved copy of this page first and then bring fresh data; a new key makes the table start from the fresh data.
  const key = `${shared.maxDays}|${shared.price}|` + rows.map((r) => `${r.id}:${r.limit}:${r.maxDays}:${r.price}:${r.deals.map((d) => d.id + d.hidden).join()}:${r.reacts.likes}.${r.reacts.shares}.${r.reacts.clicks}:${r.off}:${r.access.on}${r.access.setAt}${r.access.qrPage}${r.access.showCount}${r.access.showMessages}:${r.loc?.lat},${r.loc?.lng},${r.loc?.area}:${r.qrSigned}:${Object.values(r.taps).map((t) => t.open + t.directions + t.call).join()}`).join("|");
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <AdminDeals key={key} rows={rows} shared={{ maxDays: shared.maxDays, price: shared.price }} />
    </div>
  );
}
