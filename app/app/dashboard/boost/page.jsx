import { redirect } from "next/navigation";
import BoostScreen from "@/components/BoostScreen";
import PageHead from "@/components/PageHead";
import PausedNotice from "@/components/PausedNotice";
import { card, ownerMain } from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { getOwnerContext } from "@/lib/ownerContext";
import { tr } from "@/lib/ownerLang";
import { getOwnerLang } from "@/lib/ownerLangServer";

export const metadata = { title: `Boost · ${BRAND.name}` };
export const dynamic = "force-dynamic";

/** The owner pays to be shown first, or to put a picture on the Nearby Deals banner. Only for shops the admin switched Boost on for. */
export default async function BoostPage() {
  const { shop, paused } = await getOwnerContext();
  if (!shop) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10">
        <p className={card}>Your account isn’t linked to a shop yet. Please contact support.</p>
      </main>
    );
  }
  if (!shop.boostOn) redirect("/app/dashboard"); // the admin hasn't switched Boost on for this shop
  if (paused) {
    return (
      <main className="px-4 py-10 sm:py-16">
        <PausedNotice reason={paused} shopName={shop.name} endedAt={shop.status === "trial" ? shop.trialEndsAt : shop.paidUntil} />
      </main>
    );
  }
  const lang = await getOwnerLang();
  const t = tr(lang);
  const w = Object.fromEntries(Object.entries(t).filter(([k]) => k.startsWith("bst")));
  return (
    <main className={ownerMain}>
      <PageHead icon="🚀" title={t.tBoost} back={{ href: "/app/dashboard", label: t.home }} />
      <BoostScreen w={w} lang={lang} />
    </main>
  );
}
