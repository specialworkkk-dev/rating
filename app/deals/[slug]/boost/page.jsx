import { notFound, redirect } from "next/navigation";
import BoostScreen from "@/components/BoostScreen";
import DealsSignOut from "@/components/DealsSignOut";
import DealsTabs from "@/components/DealsTabs";
import LkFrame from "@/components/look/LkFrame";
import PausedNotice from "@/components/PausedNotice";
import { connectDB } from "@/lib/db";
import { shopFromAccessCookie, validSlug } from "@/lib/dealsAccess";
import { getLook } from "@/lib/nearbyOpts";
import { tr } from "@/lib/ownerLang";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { pauseReason } from "@/lib/shop";

export const metadata = { title: "Boost" };
export const dynamic = "force-dynamic";

/** The products-only link's Boost page, only when the admin switched Boost on for this shop. */
export default async function DealsBoostPage({ params }) {
  const { slug } = await params;
  if (!validSlug(slug)) notFound();
  await connectDB();
  const access = await shopFromAccessCookie(slug);
  if (!access?.boostOn) redirect(`/deals/${slug}`); // not signed in, or the admin has Boost off for this shop
  const lang = await getOwnerLang();
  const t = tr(lang);
  const paused = pauseReason(access);
  const w = Object.fromEntries(Object.entries(t).filter(([k]) => k.startsWith("bst")));
  const qrTab = access.qrPage || access.showCount || access.showMessages ? (access.showCount || access.showMessages ? t.dlTabRatings : t.dlTabQr) : null;
  const screen = paused ? <PausedNotice reason={paused} shopName={access.name} endedAt={access.status === "trial" ? access.trialEndsAt : access.paidUntil} deals /> : <BoostScreen w={w} lang={lang} slug={slug} />;
  if ((await getLook()).lookLari) return <LkFrame slug={slug} name={access.name} lang={lang} t={t} active="boost" qr={qrTab} poster={access.shopPoster ? t.dlTabPoster : null} boost={t.tabBoost}>{screen}</LkFrame>;
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
      <div className="flex items-center gap-3">
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">🏷️ {access.name}</h1>
        <DealsSignOut slug={slug} label={t.dlSignOut} />
      </div>
      <DealsTabs slug={slug} active="boost" products={t.dlTabProducts} qr={qrTab} poster={access.shopPoster ? t.dlTabPoster : null} boost={t.tabBoost} />
      {screen}
    </main>
  );
}
