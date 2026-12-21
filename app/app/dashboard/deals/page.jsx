import Link from "next/link";
import DealsScreen from "@/components/DealsScreen";
import LangSwitch from "@/components/LangSwitch";
import PausedNotice from "@/components/PausedNotice";
import { card } from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { getOwnerContext } from "@/lib/ownerContext";
import { tr } from "@/lib/ownerLang";
import { getOwnerLang } from "@/lib/ownerLangServer";

export const metadata = { title: `Products on discount · ${BRAND.name}` };

/** The owner lists the products they have on discount; nearby customers see them in the Nearby Deals app. */
export default async function DealsPage() {
  const { shop, paused } = await getOwnerContext();
  if (!shop) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10">
        <p className={card}>Your account isn’t linked to a shop yet. Please contact support.</p>
      </main>
    );
  }
  if (paused) {
    return (
      <main className="px-4 py-10 sm:py-16">
        <PausedNotice reason={paused} shopName={shop.name} endedAt={shop.status === "trial" ? shop.trialEndsAt : shop.paidUntil} />
      </main>
    );
  }
  const lang = await getOwnerLang();
  const t = tr(lang);
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/app/dashboard" className="rounded-full bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-200">
          ‹ {t.home}
        </Link>
        <h1 className="text-2xl font-bold">🏷️ {t.tDeals}</h1>
      </div>
      <DealsScreen shop={shop} lang={lang} />
      <LangSwitch lang={lang} label={t.language} />
    </main>
  );
}
