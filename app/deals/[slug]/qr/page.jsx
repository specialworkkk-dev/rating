import { notFound, redirect } from "next/navigation";
import DealsTabs from "@/components/DealsTabs";
import DealsSignOut from "@/components/DealsSignOut";
import LangSwitch from "@/components/LangSwitch";
import PausedNotice from "@/components/PausedNotice";
import QrPoster from "@/components/QrPoster";
import { card } from "@/components/ui";
import { connectDB } from "@/lib/db";
import { shopFromAccessCookie, validSlug } from "@/lib/dealsAccess";
import { ratingCounts } from "@/lib/dealsRatingCount";
import { tr } from "@/lib/ownerLang";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { POSTER_DESIGN } from "@/lib/posterDesign";
import { pauseReason } from "@/lib/shop";
import { siteUrl } from "@/lib/site";
import Shop from "@/models/Shop";

export const metadata = { title: "Rating QR" };
export const dynamic = "force-dynamic";

/** The second page of a products-only link: the shop's rating QR poster. Only exists while the admin has switched it on for this shop. */
export default async function DealsQrPage({ params }) {
  const { slug } = await params;
  if (!validSlug(slug)) notFound();
  await connectDB();
  const access = await shopFromAccessCookie(slug);
  if (!access || !access.qrPage) redirect(`/deals/${slug}`); // not signed in, or the admin has this page off
  const lang = await getOwnerLang();
  const t = tr(lang);
  const shop = await Shop.findById(access._id).select("name slug updatedAt qrSigned qrVersion status trialEndsAt paidUntil").lean();
  if (!shop) notFound();
  const paused = pauseReason(shop);
  const base = await siteUrl();
  const counts = !paused && access.showCount ? await ratingCounts(shop._id) : null; // numbers only, when the admin allows it
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
      <div className="flex items-center gap-3">
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">🏷️ {shop.name}</h1>
        <DealsSignOut slug={slug} label={t.dlSignOut} />
      </div>
      <DealsTabs slug={slug} active="qr" products={t.dlTabProducts} qr={t.dlTabQr} />
      {paused ? (
        <PausedNotice reason={paused} shopName={shop.name} endedAt={shop.status === "trial" ? shop.trialEndsAt : shop.paidUntil} deals />
      ) : (
        <>
        {counts && (
          <section className={`${card} space-y-3`} data-testid="rating-counts">
            <h2 className="text-lg font-bold">{t.dlRcTitle}</h2>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[[t.dlRcToday, counts.today], [t.dlRcMonth, counts.month], [t.dlRcAll, counts.all]].map(([label, n]) => (
                <div key={label} className="rounded-xl bg-stone-100 px-2 py-3">
                  <p className="text-2xl font-extrabold tabular-nums">{n}</p>
                  <p className="text-xs text-stone-600">{label}</p>
                </div>
              ))}
            </div>
          </section>
        )}
        <section className={`${card} space-y-3`}>
          <h2 className="text-lg font-bold">{t.dlQrTitle}</h2>
          <p className="text-sm text-stone-700">{t.dlQrHint}</p>
          <p className="text-xs text-muted">{t.dlQrNote}</p>
          <QrPoster
            endpoint={`/api/deals/${slug}/qr`}
            ratingUrl={`${base}/r/${shop.slug}`}
            version={`${shop.slug}-${shop.updatedAt?.getTime?.() ?? ""}-${shop.qrSigned ? shop.qrVersion || 1 : 0}-${POSTER_DESIGN}`}
          />
        </section>
        </>
      )}
      <LangSwitch lang={lang} label={t.language} />
    </main>
  );
}
