import DealsScreen from "@/components/DealsScreen";
import PageHead from "@/components/PageHead";
import PausedNotice from "@/components/PausedNotice";
import { card, ownerMain } from "@/components/ui";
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
    <main className={ownerMain}>
      <PageHead icon="🏷️" title={t.tDeals} back={{ href: "/app/dashboard", label: t.home }} />
      <DealsScreen shop={shop} lang={lang} />
    </main>
  );
}
