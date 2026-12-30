import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import DealsInstall, { DealsInstallChip } from "@/components/DealsInstall";
import DealsLogin from "@/components/DealsLogin";
import DealsTabs from "@/components/DealsTabs";
import DealsScreen from "@/components/DealsScreen";
import DealsSignOut from "@/components/DealsSignOut";
import LangSwitch from "@/components/LangSwitch";
import PausedNotice from "@/components/PausedNotice";
import PlanEndingPopup from "@/components/PlanEndingPopup";
import { connectDB } from "@/lib/db";
import { tidySlug } from "@/lib/dealsCore";
import { shopFromAccessCookie, touchSeen, validSlug } from "@/lib/dealsAccess";
import { failKey, loginHelpState } from "@/lib/dealsLockout";
import { tr } from "@/lib/ownerLang";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { planEnding } from "@/lib/planEnding";
import { pauseReason } from "@/lib/shop";
import { getSupportPhone } from "@/lib/supportPhone";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

export const dynamic = "force-dynamic";

/** A shop's password link: one text box, then only the products page. Nothing else of the app is reachable from here. */
export default async function DealsLinkPage({ params }) {
  const { slug } = await params;
  const tidy = tidySlug(slug);
  if (tidy !== slug && validSlug(tidy)) redirect(`/deals/${tidy}`); // a link typed in capitals, or forwarded with a full stop stuck to it
  if (!validSlug(slug)) notFound();
  await connectDB();
  const lang = await getOwnerLang();
  const t = tr(lang);
  const words = Object.fromEntries(Object.entries(t).filter(([k]) => k.startsWith("dl")));

  const shop = await shopFromAccessCookie(slug);
  if (!shop) {
    const found = await Shop.findOne({ slug }).select("_id name").lean();
    const access = found ? await DealsAccess.findById(found._id).select("on").lean() : null;
    if (!access?.on) notFound(); // a shop without this link looks like any other missing page
    // A page opened again after wrong tries still knows: the 30-second wait that is running, and the help number once 5 were made.
    const initial = await loginHelpState(failKey(await headers(), slug), found._id);
    return (
      <main className="grid min-h-dvh place-items-center px-4 py-10">
        <div className="w-full space-y-5">
          <DealsLogin slug={slug} shopName={found.name} w={words} initial={initial} />
          <div className="mx-auto max-w-sm">
            <LangSwitch lang={lang} label={t.language} />
          </div>
        </div>
      </main>
    );
  }

  await touchSeen(shop);
  const paused = pauseReason(shop);
  const ending = paused ? null : planEnding(shop);
  const supportPhone = ending ? await getSupportPhone() : "";
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
      <div className="flex items-center gap-3">
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">🏷️ {shop.name}</h1>
        <DealsInstallChip lang={lang} />
        <DealsSignOut slug={slug} label={t.dlSignOut} />
      </div>
      {(shop.qrPage || shop.showCount || shop.showMessages || shop.shopPoster || shop.boostOn) && <DealsTabs slug={slug} active="products" products={t.dlTabProducts} qr={shop.qrPage || shop.showCount || shop.showMessages ? (shop.showCount || shop.showMessages ? t.dlTabRatings : t.dlTabQr) : null} poster={shop.shopPoster ? t.dlTabPoster : null} boost={shop.boostOn ? t.tabBoost : null} />}
      {paused ? <PausedNotice reason={paused} shopName={shop.name} endedAt={shop.status === "trial" ? shop.trialEndsAt : shop.paidUntil} deals /> : <DealsScreen shop={shop} lang={lang} slug={slug} />}
      <LangSwitch lang={lang} label={t.language} />
      <DealsInstall lang={lang} />
      {ending && <PlanEndingPopup ending={ending} phone={supportPhone} shopName={shop.name} shopKey={String(shop._id)} lang={lang} deals />}
    </main>
  );
}
