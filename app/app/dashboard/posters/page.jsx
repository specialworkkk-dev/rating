import PausedNotice from "@/components/PausedNotice";
import PosterMaker from "@/components/PosterMaker";
import { card, ownerMain } from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { offersLive } from "@/lib/offers";
import { getOwnerContext } from "@/lib/ownerContext";
import { tr } from "@/lib/ownerLang";
import PageHead from "@/components/PageHead";
import { getOwnerLang } from "@/lib/ownerLangServer";

export const metadata = { title: `Poster maker · ${BRAND.name}` };

/** The poster maker on its own page: any shop can make posters, with or without offers. */
export default async function PostersPage() {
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
      <PageHead icon="🖼" title={t.tPoster} back={{ href: "/app/dashboard", label: t.home }} />
      <PosterMaker
        shopSlug={shop.slug}
        shopName={shop.name}
        logoUrl={shop.logoUrl || null}
        showBrand={!shop.hideBannerBrand}
        phone={shop.publicPhone || null}
        instagramUrl={shop.instagramUrl || null}
        facebookUrl={shop.facebookUrl || null}
        packs={shop.packs || []}
        // A "scan to follow offers" QR only makes sense for a shop whose offers page is live.
        followQr={offersLive(shop)}
        title={t.tPoster}
        openLabel={t.makePoster}
        words={{ intro: t.pmIntro, what: t.pmWhat, whatEx: t.pmWhatEx, till: t.pmTill, code: t.pmCode, note: t.pmNote }}
      />
    </main>
  );
}
