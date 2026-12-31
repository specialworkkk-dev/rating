import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import DealsSignOut from "@/components/DealsSignOut";
import DealsTabs from "@/components/DealsTabs";
import LangSwitch from "@/components/LangSwitch";
import LkFrame from "@/components/look/LkFrame";
import PausedNotice from "@/components/PausedNotice";
import QrPoster from "@/components/QrPoster";
import { card, fmtDateTime } from "@/components/ui";
import { connectDB } from "@/lib/db";
import { shopFromAccessCookie, validSlug } from "@/lib/dealsAccess";
import { ratingStats } from "@/lib/dealsRatingCount";
import { getLook } from "@/lib/nearbyOpts";
import { tr } from "@/lib/ownerLang";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { POSTER_DESIGN } from "@/lib/posterDesign";
import { brandVersion } from "@/lib/posterBrand";
import { pauseReason } from "@/lib/shop";
import { siteUrl } from "@/lib/site";
import { getFeedbackPage } from "@/lib/stats";
import Shop from "@/models/Shop";

export const metadata = { title: "Ratings" };
export const dynamic = "force-dynamic";

const MSG_PAGE = 10;

/**
 * The second page of a products-only link. The admin switches each part on separately for each shop:
 * the rating QR poster, the rating count and stats (numbers only), and the messages customers wrote.
 * Only the parts that are on are shown; with all of them off the page does not exist.
 */
export default async function DealsRatingsPage({ params, searchParams }) {
  const { slug } = await params;
  if (!validSlug(slug)) notFound();
  await connectDB();
  const access = await shopFromAccessCookie(slug);
  if (!access || !(access.qrPage || access.showCount || access.showMessages)) redirect(`/deals/${slug}`); // not signed in, or the admin has this page off
  const lang = await getOwnerLang();
  const t = tr(lang);
  const sp = await searchParams;
  const shop = await Shop.findById(access._id).select("name slug updatedAt qrSigned qrVersion status trialEndsAt paidUntil").lean();
  if (!shop) notFound();
  const paused = pauseReason(shop);
  const base = await siteUrl();
  const stats = !paused && access.showCount ? await ratingStats(shop._id) : null;
  const msgs = !paused && access.showMessages ? await getFeedbackPage(shop._id, { page: Number(sp?.m) || 1, pageSize: MSG_PAGE }) : null;
  const tabLabel = access.showCount || access.showMessages ? t.dlTabRatings : t.dlTabQr;
  const screen = paused ? (
        <PausedNotice reason={paused} shopName={shop.name} endedAt={shop.status === "trial" ? shop.trialEndsAt : shop.paidUntil} deals />
      ) : (
        <>
          {stats && (
            <section className={`${card} space-y-4`} data-testid="rating-counts">
              <h2 className="text-lg font-bold">{t.dlRcTitle}</h2>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[[t.dlRcToday, stats.today], [t.dlRcMonth, stats.month], [t.dlRcAll, stats.all]].map(([label, n]) => (
                  <div key={label} className="rounded-xl bg-stone-100 px-2 py-3">
                    <p className="text-2xl font-extrabold tabular-nums">{n}</p>
                    <p className="text-xs text-stone-600">{label}</p>
                  </div>
                ))}
              </div>
              {stats.all > 0 && (
                <div className="space-y-2 text-sm" data-testid="rating-stats">
                  <p>
                    {t.dlRsAvg}: <b className="text-lg tabular-nums">{stats.average}★</b>
                  </p>
                  <ul className="grid grid-cols-5 gap-2 text-center" aria-label={t.dlRsSplit}>
                    {[5, 4, 3, 2, 1].map((s) => (
                      <li key={s} className="rounded-xl bg-stone-50 px-1 py-2 ring-1 ring-stone-200">
                        <p className="text-lg leading-none font-extrabold tabular-nums">{stats.stars[s]}</p>
                        <p className="mt-1 text-[11px] font-medium text-stone-600">{s}★</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {msgs && (
            <section className={`${card} space-y-3`} data-testid="customer-messages">
              <h2 className="text-lg font-bold">{t.dlMsgTitle}</h2>
              {msgs.items.length === 0 ? (
                <p className="rounded-xl bg-stone-100 px-4 py-5 text-center text-sm text-muted">{t.dlMsgNone}</p>
              ) : (
                <ul className="space-y-3">
                  {msgs.items.map((f) => (
                    <li key={f.id} className="rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200" data-testid="customer-message">
                      <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                        {f.stars ? <b className="text-amber-700">{"★".repeat(f.stars)}{"☆".repeat(5 - f.stars)}</b> : null}
                        <span suppressHydrationWarning>{fmtDateTime(f.createdAt)}</span>
                      </p>
                      <p className="mt-1 text-sm break-words whitespace-pre-wrap">{f.message}</p>
                      {(f.name || f.phone) && (
                        <p className="mt-2 text-xs font-medium text-stone-700">
                          {f.name}
                          {f.name && f.phone ? " · " : ""}
                          {f.phone && <a href={`tel:${f.phone.replace(/[^\d+]/g, "")}`} className="underline">{f.phone}</a>}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {msgs.pages > 1 && (
                <p className="flex items-center justify-between text-sm">
                  {msgs.page > 1 ? <Link href={`/deals/${slug}/qr?m=${msgs.page - 1}`} className="font-semibold underline">‹ {t.dlMsgNewer}</Link> : <span />}
                  <span className="text-xs text-muted">{msgs.page} / {msgs.pages}</span>
                  {msgs.page < msgs.pages ? <Link href={`/deals/${slug}/qr?m=${msgs.page + 1}`} className="font-semibold underline">{t.dlMsgOlder} ›</Link> : <span />}
                </p>
              )}
            </section>
          )}

          {access.qrPage && (
            <section className={`${card} space-y-3`}>
              <h2 className="text-lg font-bold">{t.dlQrTitle}</h2>
              <p className="text-sm text-stone-700">{t.dlQrHint}</p>
              <p className="text-xs text-muted">{t.dlQrNote}</p>
              <QrPoster
                words={Object.fromEntries(Object.entries(t).filter(([k]) => k.startsWith("dlQp")))}
                endpoint={`/api/deals/${slug}/qr`}
                ratingUrl={`${base}/r/${shop.slug}`}
                version={`${shop.slug}-${shop.updatedAt?.getTime?.() ?? ""}-${shop.qrSigned ? shop.qrVersion || 1 : 0}-${POSTER_DESIGN}-${await brandVersion(shop)}`}
              />
            </section>
          )}
        </>
      );
  if ((await getLook()).lookLari) return <LkFrame slug={slug} name={shop.name} lang={lang} t={t} active="qr" qr={tabLabel} poster={access.shopPoster ? t.dlTabPoster : null} boost={access.boostOn ? t.tabBoost : null}>{screen}</LkFrame>;
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
      <div className="flex items-center gap-3">
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">🏷️ {shop.name}</h1>
        <DealsSignOut slug={slug} label={t.dlSignOut} />
      </div>
      <DealsTabs slug={slug} active="qr" products={t.dlTabProducts} qr={tabLabel} poster={access.shopPoster ? t.dlTabPoster : null} boost={access.boostOn ? t.tabBoost : null} />
      {screen}
      <LangSwitch lang={lang} label={t.language} />
    </main>
  );
}
