import DealsManager from "@/components/DealsManager";
import { card } from "@/components/ui";
import { connectDB } from "@/lib/db";
import { ownerDeal } from "@/lib/deals";
import { DEAL_DEFAULT_DAYS, DEAL_MAX_DAYS, istToday } from "@/lib/dealsCore";
import { imageStore } from "@/lib/imageStore";
import { tr } from "@/lib/ownerLang";
import Deal from "@/models/Deal";

/** The products-on-discount screen, shared by the owner's page and a shop's password link. `slug` is set for the password link. */
export default async function DealsScreen({ shop, lang, slug = null }) {
  const t = tr(lang);
  if (!(shop.dealsLimit > 0)) {
    return (
      <section className={`${card} space-y-2 text-center`}>
        <p className="text-4xl" aria-hidden="true">🏷️</p>
        <h2 className="text-lg font-bold">{t.dlIntroTitle}</h2>
        <p className="text-sm text-stone-700">{t.dlIntro}</p>
        <p className="text-sm text-muted">{t.dlOffMsg}</p>
      </section>
    );
  }
  await connectDB();
  const deals = (await Deal.find({ shopId: shop._id, endsAt: { $gte: new Date() } }).sort({ createdAt: -1 }).limit(100).lean()).map(ownerDeal);
  const loc = shop.dealsLocation;
  const now = new Date();
  const words = Object.fromEntries(Object.entries(t).filter(([k]) => k.startsWith("dl") || k === "cancel"));
  return (
    <DealsManager
      // The app can show a saved copy of this page first and then bring fresh data; a new key makes the screen start from the fresh data.
      key={`${shop.dealsLimit}|${loc?.lat},${loc?.lng},${loc?.area}|${deals.map((d) => d.id + d.hidden).join()}`}
      slug={slug}
      limit={shop.dealsLimit}
      initialDeals={deals}
      initialLocation={Number.isFinite(loc?.lat) ? { lat: loc.lat, lng: loc.lng, area: loc.area || "", address: loc.address || "" } : null}
      canUploadPhoto={Boolean(imageStore())}
      defaultEnds={istToday(new Date(now.getTime() + DEAL_DEFAULT_DAYS * 86400e3))}
      minEnds={istToday(now)}
      maxEnds={istToday(new Date(now.getTime() + DEAL_MAX_DAYS * 86400e3))}
      w={words}
    />
  );
}
