import { notFound, redirect } from "next/navigation";
import DealsSignOut from "@/components/DealsSignOut";
import DealsTabs from "@/components/DealsTabs";
import LkFrame from "@/components/look/LkFrame";
import PausedNotice from "@/components/PausedNotice";
import ShopPoster from "@/components/ShopPoster";
import { connectDB } from "@/lib/db";
import { getPosterBrand } from "@/lib/posterBrand";
import { shopFromAccessCookie, validSlug } from "@/lib/dealsAccess";
import { nearbyUrl } from "@/lib/nearbyPromoCore";
import { getLook } from "@/lib/nearbyOpts";
import { tr } from "@/lib/ownerLang";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { pauseReason } from "@/lib/shop";
import { siteUrl } from "@/lib/site";
import Shop from "@/models/Shop";

export const metadata = { title: "Shop poster" };
export const dynamic = "force-dynamic";

/**
 * The third page of a products-only link, only when the admin has switched "Shop poster" on for that shop: a loud "Special offer"
 * poster whose QR opens the shop in the Nearby Deals app. Made in the browser; nothing is stored.
 */
export default async function DealsPosterPage({ params }) {
  const { slug } = await params;
  if (!validSlug(slug)) notFound();
  await connectDB();
  const access = await shopFromAccessCookie(slug);
  if (!access?.shopPoster) redirect(`/deals/${slug}`); // not signed in, or the admin has this page off
  const lang = await getOwnerLang();
  const t = tr(lang);
  const shop = await Shop.findById(access._id).select("name slug status trialEndsAt paidUntil dealsLocation brandNearbyPoster").lean();
  if (!shop) notFound();
  const paused = pauseReason(shop);
  const base = await siteUrl();
  const w = Object.fromEntries(Object.entries(t).filter(([k]) => k.startsWith("dlPoster")));
  const brand = !paused && shop.brandNearbyPoster ? await getPosterBrand() : null; // the "Nearby Deals" badge above the QR, only when the admin switched it on for this shop
  const qrTab = access.qrPage || access.showCount || access.showMessages ? (access.showCount || access.showMessages ? t.dlTabRatings : t.dlTabQr) : null;
  const screen = paused ? (
        <PausedNotice reason={paused} shopName={shop.name} endedAt={shop.status === "trial" ? shop.trialEndsAt : shop.paidUntil} deals />
      ) : (
        <ShopPoster slug={shop.slug} name={shop.name} area={shop.dealsLocation?.area || ""} url={nearbyUrl(base, shop.slug)} lang={lang} w={w} brand={brand ? { text: brand.text, logo: brand.logo } : null} />
      );
  if ((await getLook()).lookLari) return <LkFrame slug={slug} name={shop.name} lang={lang} t={t} active="poster" qr={qrTab} poster={t.dlTabPoster} boost={access.boostOn ? t.tabBoost : null}>{screen}</LkFrame>;
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
      <div className="flex items-center gap-3">
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">🏷️ {shop.name}</h1>
        <DealsSignOut slug={slug} label={t.dlSignOut} />
      </div>
      <DealsTabs slug={slug} active="poster" products={t.dlTabProducts} qr={qrTab} poster={t.dlTabPoster} boost={access.boostOn ? t.tabBoost : null} />
      {screen}
    </main>
  );
}
