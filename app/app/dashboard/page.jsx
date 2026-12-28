import { cookies } from "next/headers";
import Link from "next/link";
import DashboardHero from "@/components/DashboardHero";
import OwnerActions from "@/components/OwnerActions";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { tr } from "@/lib/ownerLang";
import Offer from "@/models/Offer";
import FairReviewRules from "@/components/FairReviewRules";
import FairRulesAgree from "@/components/FairRulesAgree";
import FeedbackReminder from "@/components/FeedbackReminder";
import FestivalReminder from "@/components/FestivalReminder";
import { upcomingFestival } from "@/lib/festivals";
import { istDayKey } from "@/lib/totals";
import { feedbackReminderCount } from "@/lib/feedbackReminder";
import { hasAgreedToTerms } from "@/lib/legal";
import { getTermsVersion } from "@/lib/tokenSettings";
import GettingStarted from "@/components/GettingStarted";
import PausedNotice from "@/components/PausedNotice";
import OwnerWalletCard from "@/components/OwnerWalletCard";
import QrPoster from "@/components/QrPoster";
import LinkCardSetup from "@/components/LinkCardSetup";
import ShopSocialCard from "@/components/ShopSocialCard";
import SpikeWarning from "@/components/SpikeWarning";
import StatsCards from "@/components/StatsCards";
import { card, fmtDate, ownerMain } from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { POSTER_DESIGN } from "@/lib/posterDesign";
import { brandVersion } from "@/lib/posterBrand";
import { fmtNum } from "@/lib/format";
import { getOwnerContext } from "@/lib/ownerContext";
import { plainLinkCard } from "@/lib/linkCardCore";
import ShopPage from "@/models/ShopPage";
import { getShopSpike } from "@/lib/spike";
import { addonLabels } from "@/lib/addons";
import { formatINR, holdDiscountPct, totalPrice } from "@/lib/pricing";
import { holdDiscountStatus, TOKEN_SYMBOL } from "@/lib/holdDiscount";
import { walletState } from "@/lib/ownerWallet";
import { siteUrl } from "@/lib/site";
import { getDailySeries, getShopStats, hasAnyRating, normalizeRange, sinceFor } from "@/lib/stats";

export const metadata = { title: `Dashboard · ${BRAND.name}` };

const RANGES = [
  { key: "7", label: "7 days" },
  { key: "30", label: "30 days" },
  { key: "all", label: "All time" },
];

export default async function DashboardPage({ searchParams }) {
  const { shop, paused } = await getOwnerContext();
  if (!shop) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <p className={card}>Your account isn’t linked to a shop yet. Please contact support.</p>
      </main>
    );
  }

  // While paused, the owner sees only the paused notice: clear, and no data shown.
  if (paused) {
    return (
      <main className="px-4 py-10 sm:py-16">
        <PausedNotice reason={paused} shopName={shop.name} endedAt={shop.status === "trial" ? shop.trialEndsAt : shop.paidUntil} />
      </main>
    );
  }

  const range = normalizeRange((await searchParams).range);
  const sparkDays = range === "7" ? 7 : 30;
  // Everything loads in parallel; the day-by-day series feeds the sparklines.
  const lang = await getOwnerLang();
  const words = tr(lang);
  const [stats, base, series, everRated, spike, termsVersion, hold, sentAny, shopPageDoc, oldFeedbackCount] = await Promise.all([
    getShopStats(shop._id, sinceFor(range)),
    siteUrl(),
    getDailySeries(shop._id, sparkDays),
    hasAnyRating(shop._id),
    getShopSpike(shop._id),
    getTermsVersion(),
    holdDiscountStatus(),
    shop.offersEnabled ? Offer.exists({ shopId: shop._id }) : true,
    shop.shopPageEnabled ? ShopPage.findOne({ shopId: shop._id }).select("published").lean() : null,
    feedbackReminderCount(shop), // read only; asked together with the rest instead of one more round trip afterwards
  ]);
  const shopPageLive = Boolean(shopPageDoc?.published);
  // Every 2 months: suggest deleting feedback older than 2 months (never automatic).
  const oldFeedback = hasAgreedToTerms(shop, termsVersion) ? oldFeedbackCount : 0;
  const festival = paused ? null : upcomingFestival(istDayKey(new Date()));
  const festivalDismissed = festival ? Boolean((await cookies()).get(`rb_fest_${festival.date}`)) : false;
  const ratingUrl = `${base}/r/${shop.slug}`;
  const until = shop.status === "trial" ? shop.trialEndsAt : shop.paidUntil;
  const daysLeft = until ? Math.max(0, Math.ceil((new Date(until) - Date.now()) / 86400000)) : null;

  const planText =
    shop.status === "trial"
      ? `Free trial${daysLeft != null ? ` · ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left` : ""}`
      : `${formatINR(totalPrice(shop))}/month${(() => { const a = [...(shop.offersEnabled ? ["Offers"] : []), ...addonLabels(shop)]; return a.length ? ` incl. ${a.join(", ")}` : ""; })()}${holdDiscountPct(shop) ? ` · ${TOKEN_SYMBOL} holder −${holdDiscountPct(shop)}%` : ""}${until ? ` · paid until ${fmtDate(until)}` : ""}`;

  const period = { 7: "In the last 7 days", 30: "In the last 30 days", all: "So far" }[range];
  const summary = stats.ratings
    ? `${period}, ${fmtNum(stats.ratings)} ${stats.ratings === 1 ? "customer" : "customers"} rated you ${stats.average.toFixed(1)}★, ${fmtNum(stats.googleClicks + (stats.directGoogle || 0))} went on to Google${
        stats.unreadFeedback ? `, and you have ${fmtNum(stats.unreadFeedback)} unread ${stats.unreadFeedback === 1 ? "message" : "messages"}` : ""
      }.`
    : everRated
      ? `${period}, no new ratings yet. Make sure your QR poster is easy to see.`
      : "Your rating page is ready. Put up your QR poster and invite every customer to scan.";

  return (
    <>
      <main className={ownerMain}>
        {oldFeedback > 0 && <FeedbackReminder count={oldFeedback} />}
        <SpikeWarning spike={spike} />

        {/* Who you are and whether you are live, first. */}
        <DashboardHero shop={shop} planText={planText} summary={summary} ratingUrl={ratingUrl} unread={stats.unreadFeedback} />

        {/* A step that blocks everything else comes before the shortcuts. */}
        {!hasAgreedToTerms(shop, termsVersion) && <FairRulesAgree rulesDone={Boolean(shop.rulesAcceptedAt)} />}

        <OwnerActions
          lang={lang}
          offers={Boolean(shop.offersEnabled)}
          shopPage={Boolean(shop.shopPageEnabled)}
          wheel={Boolean(shop.offersEnabled && shop.wheelEnabled)}
          deals={shop.dealsLimit > 0}
          boost={Boolean(shop.boostOn)}
          unread={stats.unreadFeedback}
          nextStep={!everRated ? "qr" : !sentAny ? "offer" : null}
        />

        {festival && <FestivalReminder festival={festival} offersOn={Boolean(shop.offersEnabled)} dismissed={festivalDismissed} />}
        {!everRated && <GettingStarted />}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <h2 className="text-lg font-semibold">Overview</h2>
          <div className="ml-auto flex rounded-xl bg-stone-200/60 p-1 text-sm">
            {RANGES.map((r) => (
              <Link
                key={r.key}
                href={`/app/dashboard?range=${r.key}`}
                scroll={false}
                className={`rounded-lg px-3 py-1.5 ${range === r.key ? "bg-white font-medium shadow-sm" : "text-stone-600 hover:text-ink"}`}
              >
                {r.label}
              </Link>
            ))}
          </div>
        </div>

        <StatsCards stats={stats} series={series} />


        {hold.active && hasAgreedToTerms(shop, termsVersion) && <OwnerWalletCard initial={walletState(shop, hold)} symbol={TOKEN_SYMBOL} />}
        <div id="qr" className="scroll-mt-32" />
        {shop.qrSigned && (
          <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
            🔏 Your poster’s QR is signed by Review Booster. Download and print the poster below, and use only that one. Customers who scan it can rate you as usual.
          </p>
        )}
        <QrPoster
          endpoint="/api/dashboard/qr"
          ratingUrl={ratingUrl}
          version={`${shop.slug}-${shop.updatedAt?.getTime?.() ?? ""}-${shop.qrSigned ? shop.qrVersion || 1 : 0}-${POSTER_DESIGN}-${await brandVersion(shop)}`}
        />
        {/* The poster above is the main thing to share. The extras (social buttons, Link card) wait in one closed box so the page stays short. */}
        <details className="group" data-testid="more-share">
          <summary className={`${card} flex cursor-pointer list-none items-center justify-between gap-3 !py-3`}>
            <span>
              <span className="block font-semibold">{words.moreShare}</span>
              <span className="block text-xs text-muted">{shop.offersEnabled || shopPageLive ? words.moreShareSub : words.moreShareSub1}</span>
            </span>
            <span aria-hidden="true" className="text-stone-500 transition group-open:rotate-180">▾</span>
          </summary>
          <div className="mt-4 space-y-4">
            <ShopSocialCard instagram={shop.instagramUrl || ""} facebook={shop.facebookUrl || ""} />
            {(shop.offersEnabled || shopPageLive) && (
              <LinkCardSetup
                baseUrl={base}
                slug={shop.slug}
                shopName={shop.name}
                initial={plainLinkCard(shop.linkCard)}
                can={{ offers: Boolean(shop.offersEnabled), shop: shopPageLive }}
              />
            )}
          </div>
        </details>
        {shop.rulesAcceptedAt && (
          <details className={`${card} group`}>
            <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
              Google’s review rules
              <span className="text-sm font-normal text-muted">
                Agreed {fmtDate(shop.rulesAcceptedAt)} · <span className="group-open:hidden">Show</span>
                <span className="hidden group-open:inline">Hide</span>
              </span>
            </summary>
            <div className="mt-4">
              <FairReviewRules />
            </div>
          </details>
        )}
      </main>
    </>
  );
}
