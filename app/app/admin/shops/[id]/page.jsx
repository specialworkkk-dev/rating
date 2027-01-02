import { POSTER_DESIGN } from "@/lib/posterDesign";
import mongoose from "mongoose";
import Link from "next/link";
import { notFound } from "next/navigation";
import AddonsPanel from "@/components/AddonsPanel";
import AdminLariTab from "@/components/AdminLariTab";
import BillingPanel from "@/components/BillingPanel";
import BoostShopPanel from "@/components/BoostShopPanel";
import CopyButton from "@/components/CopyButton";
import DeleteShopPanel from "@/components/DeleteShopPanel";
import { closingMoney } from "@/lib/shopMoney";
import OwnerForm from "@/components/OwnerForm";
import PosterBrandPanel from "@/components/PosterBrandPanel";
import QrPoster from "@/components/QrPoster";
import SignedQrPanel from "@/components/SignedQrPanel";
import ShopContactCard from "@/components/ShopContactCard";
import ShopTabs, { SHOP_TABS } from "@/components/ShopTabs";
import StatusBadge from "@/components/StatusBadge";
import TabPending from "@/components/TabPending";
import ShopForm from "@/components/ShopForm";
import SpikeWarning from "@/components/SpikeWarning";
import SuspiciousPanel from "@/components/SuspiciousPanel";
import { btnSecondary, card, fmtDate } from "@/components/ui";
import { can, SHOP_TAB_PERMS } from "@/lib/permissions";
import { requirePagePerm } from "@/lib/session";
import { getDealsSettings } from "@/lib/dealsSettings";
import { getPosterBrand } from "@/lib/posterBrand";
import { shopReactionTotals } from "@/lib/dealReactions";
import { ownerDeal } from "@/lib/deals";
import { isShopActive, pauseReason } from "@/lib/shop";
import { telHref } from "@/lib/phone";
import { categoriesFor } from "@/lib/dealsCore";
import { getOpts } from "@/lib/nearbyOpts";
import { getSupportPhone } from "@/lib/supportPhone";
import Deal from "@/models/Deal";
import DealsAccess from "@/models/DealsAccess";
import { adminShop } from "@/lib/shopInput";
import { ratingQrUrl } from "@/lib/shopQr";
import { siteUrl } from "@/lib/site";
import { ticketSecret } from "@/lib/ticketSecret";
import { getTermsVersion } from "@/lib/tokenSettings";
import { getShopSpike } from "@/lib/spike";
import StatsCards from "@/components/StatsCards";
import { fmtNum } from "@/lib/format";
import { getDailySeries, getShopStats, getSuspiciousBursts, normalizeRange, sinceFor } from "@/lib/stats";
import { getTotals } from "@/lib/totals";
import Feedback from "@/models/Feedback";
import Shop from "@/models/Shop";
import User from "@/models/User";

export const metadata = { title: "Shop · Admin" };

const RANGES = [
  { key: "7", label: "7 days" },
  { key: "30", label: "30 days" },
  { key: "all", label: "All time" },
];

export default async function AdminShopPage({ params, searchParams }) {
  const me = await requirePagePerm(Object.values(SHOP_TAB_PERMS)); // any one of the tabs is enough to open the shop
  const { id } = await params;
  const { created, range: rangeParam, tab: tabParam } = await searchParams;
  const range = normalizeRange(rangeParam);
  if (!mongoose.isValidObjectId(id)) notFound();
  // Only the tabs this person may use; a tab they may not open falls back to the first they may.
  const allowed = SHOP_TABS.filter((t) => can(me, SHOP_TAB_PERMS[t.key])).map((t) => t.key);
  const wanted = SHOP_TABS.some((t) => t.key === tabParam) ? tabParam : created ? "owner" : "overview"; // a new shop opens on the owner tab
  const tab = allowed.includes(wanted) ? wanted : allowed[0];

  const [doc, lariAccess] = await Promise.all([Shop.findById(id).lean(), DealsAccess.findById(id).select("on").lean()]);
  if (!doc) notFound();
  const lariOn = Boolean(lariAccess?.on); // a products-only (lari wala) shop: its products link matters more than the rating link
  const owner = doc.ownerId ? await User.findById(doc.ownerId).select("name email").lean() : null;
  const shop = adminShop(doc, owner, await getTermsVersion());
  const base = await siteUrl();
  const ratingUrl = `${base}/r/${shop.slug}`;
  const productsUrl = `${base}/deals/${shop.slug}`;
  const live = isShopActive(doc);
  const expired = doc.status !== "paused" && !live;
  const ends = doc.status === "trial" ? doc.trialEndsAt : doc.status === "active" ? doc.paidUntil : null;
  const brand = tab === "qr" ? await getPosterBrand() : null; // the badge line shown in the QR tab
  const posterVersion = `${shop.slug}-${doc.updatedAt?.getTime?.() ?? ""}-${doc.qrSigned ? doc.qrVersion || 1 : 0}-${POSTER_DESIGN}-${doc.brandRatingPoster ? brand?.key || "b" : "n"}`;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/app/admin" className="inline-block text-sm text-stone-600 hover:text-ink">
        ← All shops
      </Link>

      {/* Always on top: who this is, where it stands, and the things you reach for most. */}
      <header className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 flex-1 text-xl font-bold break-words">{shop.name}</h1>
          <StatusBadge shop={{ ...shop, status: doc.status, trialEndsAt: doc.trialEndsAt, paidUntil: doc.paidUntil }} />
        </div>
        <p className="text-xs text-muted">
          {doc.status === "paused" ? "Paused" : ends ? `${doc.status === "trial" ? "Trial" : "Paid"} until ${fmtDate(ends)}` : doc.status === "active" ? "Paid, no end date" : "Trial"}
          {" · "}
          {shop.owner ? shop.owner.email : "no owner login"}
        </p>
        {lariOn && (
          <div className="space-y-1" data-testid="products-link-row">
            <p className="text-xs font-semibold text-stone-600">Products link (the vendor opens this)</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 rounded-lg bg-stone-100 px-3 py-2 text-sm break-all">{productsUrl}</code>
              <CopyButton text={productsUrl} />
              <a href={productsUrl} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
                Open
              </a>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {lariOn && <span className="w-full text-xs font-semibold text-stone-600">Rating page link</span>}
          <code className={`min-w-0 rounded-lg bg-stone-100 px-3 py-2 break-all ${lariOn ? "text-xs text-stone-600" : "text-sm"}`}>{ratingUrl}</code>
          <CopyButton text={ratingUrl} />
          <a href={ratingUrl} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
            Open
          </a>
          {shop.contact?.phone && (
            <a href={telHref(shop.contact.phone)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
              📞 Call{shop.contact.name ? ` ${shop.contact.name}` : ""}
            </a>
          )}
        </div>
      </header>

      {created && (
        <p className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-200">
          Shop created with a 15-day free trial. Next, create the owner login below.
        </p>
      )}

      <ShopTabs shopId={shop.id} active={tab} allowed={allowed} alerts={{ plan: expired }} />

      {tab === "overview" && <OverviewTab doc={doc} shop={shop} range={range} canRemove={can(me, "delete")} />}

      {tab === "plan" && (
        <>
          <BillingPanel shop={shop} />
          <AddonsPanel shop={shop} />
          {can(me, "deals_billing") && <BoostShopPanel shopId={shop.id} on={Boolean(doc.boostOn)} discountPct={doc.boostDiscountPct || 0} free={doc.boostFree || 0} />}
        </>
      )}

      {tab === "owner" && (
        <>
          <ShopContactCard shopId={shop.id} contact={shop.contact} />
          <OwnerForm
            shopId={shop.id}
            owner={shop.owner}
            rulesAcceptedAt={shop.rulesAcceptedAt}
            rulesAcceptedVia={shop.rulesAcceptedVia}
            termsAgreed={shop.termsAgreed}
            termsAcceptedAt={shop.termsAcceptedAt}
          />
          <ShopForm shop={shop} lariOn={lariOn} />
        </>
      )}

      {tab === "qr" && (
        <>
          <SignedQrPanel
            shopId={shop.id}
            on={Boolean(doc.qrSigned)}
            version={doc.qrVersion || 1}
            hasGoogle={Boolean(doc.googlePlaceId)}
            signedUrl={`${ratingQrUrl(base, doc, ticketSecret())}${doc.qrSigned ? "&src=nfc" : ""}`}
          />
          <PosterBrandPanel shopId={shop.id} rating={Boolean(doc.brandRatingPoster)} nearby={Boolean(doc.brandNearbyPoster)} line={brand?.text.en || ""} />
          <QrPoster endpoint={`/api/admin/shops/${shop.id}/qr`} ratingUrl={ratingUrl} version={posterVersion} />
        </>
      )}

      {tab === "lari" && <LariTab doc={doc} shop={shop} />}

      {tab === "danger" && <DangerTab doc={doc} shop={shop} />}
    </div>
  );
}

/** Figures, alerts and unusual activity: what you look at to see how the shop is doing. */
async function OverviewTab({ doc, shop, range, canRemove }) {
  const [stats, bursts, spike, series] = await Promise.all([
    getShopStats(doc._id, sinceFor(range)),
    getSuspiciousBursts(doc._id),
    getShopSpike(doc._id),
    getDailySeries(doc._id, range === "7" ? 7 : 30),
  ]);
  return (
    <>
      <SpikeWarning spike={spike} variant="admin" />
      <SuspiciousPanel shopId={shop.id} bursts={bursts} canRemove={canRemove} />
      {/* The shop's figures: the same cards and star breakdown its owner sees. */}
      <section id="figures" className="scroll-mt-20 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-lg font-semibold">Ratings &amp; figures</h2>
            {stats.unreadFeedback > 0 && <p className="text-xs text-muted">{fmtNum(stats.unreadFeedback)} unread feedback for the owner</p>}
          </div>
          <div className="ml-auto flex rounded-xl bg-stone-200/60 p-1 text-sm">
            {RANGES.map((r) => (
              <Link
                key={r.key}
                href={`/app/admin/shops/${shop.id}?tab=overview&range=${r.key}`}
                scroll={false}
                replace
                aria-current={range === r.key ? "page" : undefined}
                className={`relative rounded-lg px-3 py-1.5 whitespace-nowrap ${range === r.key ? "bg-white font-medium shadow-sm" : "text-stone-600 hover:text-ink"}`}
              >
                {r.label}
                <TabPending />
              </Link>
            ))}
          </div>
        </div>
        <StatsCards stats={stats} series={series} narrow />
      </section>
    </>
  );
}

/** Deals / products-only (lari wala): rules, password link, location and products, all in one place. */
async function LariTab({ doc, shop }) {
  const now = new Date();
  const [access, live, shared, reacts, supportPhone, opts] = await Promise.all([
    DealsAccess.findById(doc._id).select("on hash setAt qrPage showCount showMessages shopPoster helpPhone newScreen appAt lastSeenAt").lean(),
    Deal.find({ shopId: doc._id, endsAt: { $gte: now } }).sort({ createdAt: -1 }).limit(200).lean(),
    getDealsSettings(),
    shopReactionTotals(),
    getSupportPhone().catch(() => ""),
    getOpts({ fresh: true }),
  ]);
  const photosUsed = (await Deal.distinct("imageUrl", { shopId: doc._id, imageUrl: { $type: "string", $ne: "" } })).length; // stored product photos: what the photo slots count
  const loc = doc.dealsLocation;
  const row = {
    id: shop.id,
    name: shop.name,
    slug: shop.slug,
    off: pauseReason(doc, now),
    limit: doc.dealsLimit || 0,
    photoSlots: doc.dealsPhotoSlots ?? null,
    photosUsed,
    maxDays: doc.dealsMaxDays ?? null,
    price: doc.dealsPrice ?? null,
    fee: doc.dealsFee ?? null,
    due: doc.dealsDue || null,
    publicPhone: doc.publicPhone || "",
    dealsCat: doc.dealsCat || "",
    contactPhone: shop.contact?.phone || "",
    helpForMessage: access?.helpPhone || supportPhone || "", // the number the vendor is told to call if they forget the password
    area: loc?.area || "",
    hasLocation: Number.isFinite(loc?.lat),
    loc: Number.isFinite(loc?.lat) ? { lat: loc.lat, lng: loc.lng, area: loc.area || "", address: loc.address || "" } : null,
    qrSigned: Boolean(doc.qrSigned),
    access: { appAt: access?.appAt ? access.appAt.toISOString() : null, lastSeenAt: access?.lastSeenAt ? access.lastSeenAt.toISOString() : null, newScreen: Boolean(access?.newScreen), on: Boolean(access?.on), hasPassword: Boolean(access?.hash), setAt: access?.setAt ? access.setAt.toISOString() : null, qrPage: Boolean(access?.qrPage), showCount: Boolean(access?.showCount), showMessages: Boolean(access?.showMessages), shopPoster: Boolean(access?.shopPoster), helpPhone: access?.helpPhone || "" },
    deals: live.map(ownerDeal),
    reacts: reacts[shop.id] || { likes: 0, shares: 0, clicks: 0 },
  };
  // The app may show a saved copy of this page first and then bring fresh data; a new key makes the tab start from the fresh data.
  const key = [row.publicPhone, row.dealsCat, row.access.newScreen, opts.newChips, row.limit, row.photoSlots, row.photosUsed, shared.slotsOn, shared.slots, row.maxDays, row.price, row.fee, row.due, row.loc?.lat, row.loc?.lng, row.loc?.area, row.qrSigned, row.access.on, row.access.qrPage, row.access.showCount, row.access.showMessages, row.access.shopPoster, row.access.helpPhone, row.access.setAt, row.deals.map((d) => d.id + d.hidden).join()].join("|");
  return <AdminLariTab key={key} initial={row} shared={{ maxDays: shared.maxDays, price: shared.price, slotsOn: shared.slotsOn, slots: shared.slots }} categories={categoriesFor(opts.newChips)} />;
}

async function DangerTab({ doc, shop }) {
  const [totals, feedbackCount, money] = await Promise.all([getTotals(doc._id), Feedback.countDocuments({ shopId: doc._id }), closingMoney(doc._id)]);
  return <DeleteShopPanel shop={shop} money={money} counts={{ ratings: totals.ratings, feedback: feedbackCount, scans: totals.scans + (totals.direct || 0) }} />;
}
