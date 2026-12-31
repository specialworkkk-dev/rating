import AdminDeals from "@/components/AdminDeals";
import AdminNearbyOptions from "@/components/AdminNearbyOptions";
import AdminNewLook from "@/components/AdminNewLook";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { getDealsSettings } from "@/lib/dealsSettings";
import { getGuideFlags } from "@/lib/nearbyGuide";
import { getOpts } from "@/lib/nearbyOpts";
import { shopReactionTotals } from "@/lib/dealReactions";
import { ownerDeal, tapTotals } from "@/lib/deals";
import { requirePagePerm } from "@/lib/session";
import Deal from "@/models/Deal";
import DealsAccess from "@/models/DealsAccess";
import { pauseReason } from "@/lib/shop";
import Shop from "@/models/Shop";

export const metadata = { title: "Deals · Admin · Review Booster" };
export const dynamic = "force-dynamic";

const PER = 25;
const escapeRx = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const tot = (t) => (t ? t.open + t.directions + t.call : 0);

/**
 * The shops table, one page at a time (25 shops), so it stays quick with thousands of shops. The search, "only shops that are on",
 * the sort and the period all work over EVERY shop; only the shops on the chosen page are read in full.
 */
export default async function AdminDealsPage({ searchParams }) {
  const me = await requirePagePerm("deals");
  await connectDB();
  const now = new Date();
  const sp = await searchParams;
  const range = ["7", "30", "all"].includes(sp.range) ? sp.range : "30";
  const sort = ["taps", "products", "name"].includes(sp.sort) ? sp.sort : "taps";
  const onlyOn = sp.on === "1";
  const q = String(sp.q || "").trim().slice(0, 60);
  const rx = q ? new RegExp(escapeRx(q), "i") : null;
  const filter = { ...(onlyOn ? { dealsLimit: { $gt: 0 } } : {}), ...(rx ? { $or: [{ name: rx }, { slug: rx }, { "dealsLocation.area": rx }] } : {}) };

  const [index, t7, t30, tAll, shared, reacts, liveCounts, guide, opts] = await Promise.all([
    Shop.find(filter).select("name").lean(),
    tapTotals(istToday(new Date(now.getTime() - 6 * 86400e3))),
    tapTotals(istToday(new Date(now.getTime() - 29 * 86400e3))),
    tapTotals(null),
    getDealsSettings(),
    shopReactionTotals(),
    sort === "products" ? Deal.aggregate([{ $match: { endsAt: { $gte: now } } }, { $group: { _id: "$shopId", n: { $sum: 1 } } }]) : [],
    getGuideFlags(),
    getOpts({ fresh: true }),
  ]);
  const tapMap = range === "7" ? t7 : range === "30" ? t30 : tAll;
  const live = Object.fromEntries(liveCounts.map((r) => [String(r._id), r.n]));
  const byName = (a, b) => a.name.localeCompare(b.name);
  const metric = sort === "taps" ? (x) => tot(tapMap[String(x._id)]) : sort === "products" ? (x) => live[String(x._id)] || 0 : null;
  const ordered = [...index].sort((a, b) => (metric ? metric(b) - metric(a) : 0) || byName(a, b));
  const total = ordered.length;
  const pages = Math.max(1, Math.ceil(total / PER));
  const page = Math.min(pages, Math.max(1, parseInt(sp.page, 10) || 1));
  const pageIds = ordered.slice((page - 1) * PER, page * PER).map((x) => x._id);
  const [accessDocs, shopDocs, liveDeals] = await Promise.all([
    DealsAccess.find({ _id: { $in: pageIds } }).select("on hash setAt qrPage showCount showMessages shopPoster").lean(),
    Shop.find({ _id: { $in: pageIds } }).select("name slug status trialEndsAt paidUntil googlePlaceId qrSigned dealsLimit dealsVegShop dealsLandmark dealsEntrance dealsGuideHidden dealsPhotoSlots dealsMaxDays dealsPrice dealsLocation.area dealsLocation.lat dealsLocation.lng dealsLocation.address").lean(),
    Deal.find({ shopId: { $in: pageIds }, endsAt: { $gte: now } }).sort({ createdAt: -1 }).lean(),
  ]);
  // Stored product photos per shop (one per distinct picture, live or ended but not yet cleared): what the photo slots count.
  const photoRows = !shared.slotsOn ? [] : await Deal.aggregate([{ $match: { shopId: { $in: pageIds }, imageUrl: { $type: "string", $ne: "" } } }, { $group: { _id: { s: "$shopId", u: "$imageUrl" } } }, { $group: { _id: "$_id.s", n: { $sum: 1 } } }]);
  const photosBy = Object.fromEntries(photoRows.map((r) => [String(r._id), r.n]));
  const order = new Map(pageIds.map((id, i) => [String(id), i]));
  const shops = shopDocs.sort((a, b) => order.get(String(a._id)) - order.get(String(b._id)));
  const summary = Object.values(tapMap).reduce((s, t) => ({ open: s.open + t.open, directions: s.directions + t.directions, call: s.call + t.call }), { open: 0, directions: 0, call: 0 });
  const access = Object.fromEntries(accessDocs.map((a) => [String(a._id), { on: Boolean(a.on), hasPassword: Boolean(a.hash), setAt: a.setAt ? a.setAt.toISOString() : null, qrPage: Boolean(a.qrPage), showCount: Boolean(a.showCount), showMessages: Boolean(a.showMessages), shopPoster: Boolean(a.shopPoster) }]));
  const byShop = {};
  for (const d of liveDeals) (byShop[String(d.shopId)] ||= []).push(ownerDeal(d));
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
      veg: Boolean(s.dealsVegShop),
      find: s.dealsLandmark || s.dealsEntrance ? { landmark: s.dealsLandmark || "", entrance: s.dealsEntrance || null, hidden: Boolean(s.dealsGuideHidden) } : null, // what the owner added to the walk preview
      photoSlots: s.dealsPhotoSlots ?? null,
      photosUsed: photosBy[id] || 0,
      maxDays: s.dealsMaxDays ?? null,
      price: s.dealsPrice ?? null,
      area: s.dealsLocation?.area || "",
      hasLocation: Number.isFinite(s.dealsLocation?.lat),
      loc: Number.isFinite(s.dealsLocation?.lat) ? { lat: s.dealsLocation.lat, lng: s.dealsLocation.lng, area: s.dealsLocation.area || "", address: s.dealsLocation.address || "" } : null,
      qrSigned: Boolean(s.qrSigned),
      access: access[id] || { on: false, hasPassword: false, setAt: null, qrPage: false, showCount: false, showMessages: false, shopPoster: false },
      hasGoogle: Boolean(s.googlePlaceId),
      deals: byShop[id] || [],
      reacts: reacts[id] || { likes: 0, shares: 0, clicks: 0 },
      taps: { 7: t7[id] || zero, 30: t30[id] || zero, all: tAll[id] || zero },
    };
  });
  // The app can show a saved copy of this page first and then bring fresh data; a new key makes the table start from the fresh data.
  const key = `${shared.maxDays}|${shared.price}|${shared.slotsOn}|${shared.slots}|` + rows.map((r) => `${r.id}:${r.limit}:${r.veg}:${r.find ? `${r.find.landmark}${r.find.entrance}${r.find.hidden}` : ""}:${r.maxDays}:${r.price}:${r.photoSlots}:${r.photosUsed}:${r.deals.map((d) => d.id + d.hidden).join()}:${r.reacts.likes}.${r.reacts.shares}.${r.reacts.clicks}:${r.off}:${r.access.on}${r.access.setAt}${r.access.qrPage}${r.access.showCount}${r.access.showMessages}${r.access.shopPoster}:${r.loc?.lat},${r.loc?.lng},${r.loc?.area}:${r.qrSigned}:${Object.values(r.taps).map((t) => t.open + t.directions + t.call).join()}`).join("|");
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <AdminNewLook key={`${opts.lookCustomer}${opts.lookLari}`} initial={{ lookCustomer: opts.lookCustomer, lookLari: opts.lookLari }} />
      <AdminDeals key={`${key}|${guide.walk}`} guide={guide} rows={rows} shared={{ maxDays: shared.maxDays, price: shared.price, slotsOn: shared.slotsOn, slots: shared.slots }} view={{ q, sort, range, on: onlyOn, page, pages, total, per: PER, summary }}>
        <AdminNearbyOptions initial={opts} />
      </AdminDeals>
    </div>
  );
}
