import { sheetShop } from "@/lib/nearbyUi";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { tidySlug } from "@/lib/dealsCore";
import NearbyShopActions from "@/components/NearbyShopActions";
import { DealTile } from "@/components/NearbyDeal";
import NearbyHours from "@/components/NearbyHours";
import { HereLine } from "@/components/NearbyToday";
import ReportProblem from "@/components/ReportProblem";
import ShopFront from "@/components/ShopFront";
import { getShopDeals } from "@/lib/deals";
import { getGuideFlags } from "@/lib/nearbyGuide";
import NearbyShell from "@/components/NearbyShell";
import LkIcon from "@/components/look/LkIcon";
import { Face } from "@/components/look/LkParts";
import { plain } from "@/components/look/words";
import { getLook } from "@/lib/nearbyOpts";
import { fillNb, nbt, pl } from "@/lib/nearbyLang";
import { langFromRequest } from "@/lib/nearbyLangServer";
import { rankShops } from "@/lib/nearbyRank";

export const dynamic = "force-dynamic"; // prices and dates must always be fresh

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const s = await getShopDeals(slug);
  const t = nbt(await langFromRequest());
  if (!s) return { title: "Nearby Deals" };
  const title = `${s.name} · Nearby Deals`;
  const description = fillNb(t.metaShopDesc, { n: pl(t, "products", s.deals.length), shop: s.name, area: s.area });
  const image = s.photoUrl || s.logoUrl || "/icons/nearby-512.png"; // the picture shown when this page's link is shared
  return {
    title,
    description,
    alternates: { canonical: `/nearby/shop/${s.slug}` },
    openGraph: { type: "website", siteName: "Nearby Deals", title, description, url: `/nearby/shop/${s.slug}`, images: [{ url: image, alt: s.name }] },
    twitter: { card: s.photoUrl || s.logoUrl ? "summary_large_image" : "summary", title, description, images: [image] },
  };
}

export default async function NearbyShopPage({ params }) {
  const { slug } = await params;
  const [s, { walk }, { lookCustomer: newLook, lookAt, report }] = await Promise.all([getShopDeals(slug), getGuideFlags(), getLook()]);
  if (!s) {
    const tidy = tidySlug(slug);
    if (tidy && tidy !== slug) redirect(`/nearby/shop/${tidy}`); // a link forwarded with a full stop or bracket stuck to it
    notFound();
  }
  const lang = await langFromRequest();
  const t = nbt(lang);
  const shop = sheetShop(s, null);
  const deals = rankShops([s])[0].deals; // daily essentials first
  // For Google: this is a local shop with an address and a phone (structured data, as on any business listing).
  const ld = {
    "@context": "https://schema.org",
    "@type": "Store",
    name: s.name,
    ...(s.photoUrl || s.logoUrl ? { image: s.photoUrl || s.logoUrl } : {}),
    ...(s.phone ? { telephone: s.phone } : {}),
    address: { "@type": "PostalAddress", ...(s.address ? { streetAddress: s.address } : {}), addressLocality: s.area, addressCountry: "IN" },
    ...(s.hours ? { openingHoursSpecification: [{ "@type": "OpeningHoursSpecification", dayOfWeek: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].filter((_, i) => i !== s.hours.x), opens: s.hours.o, closes: s.hours.c }] } : {}),
    ...(Number.isFinite(s.lat) && Number.isFinite(s.lng) ? { geo: { "@type": "GeoCoordinates", latitude: s.lat, longitude: s.lng } } : {}),
  };
  if (newLook)
    return (
      <NearbyShell lang={lang} look lookAt={lookAt}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
        <div className="space-y-5 pb-4">
          <section className="space-y-3">
            <Link prefetch={false} href="/nearby" data-nav="back" className="lk-text -mt-2 -ml-2.5 inline-flex items-center gap-1.5 text-[var(--lk-green)] !no-underline"><LkIcon name="back" />{plain(t.allShopsBack)}</Link>
            <div className="flex items-start gap-3">
              <Face s={s} className="!h-16 !w-16" />
              <div className="min-w-0 flex-1">
                <h1 className="text-2xl leading-tight font-extrabold break-words">{s.name}</h1>
                <p className="text-[0.9375rem] break-words text-[var(--lk-soft)]">{[s.address, s.area].filter(Boolean).join(", ")}</p>
                <NearbyHours hours={s.hours} className="mt-0.5 !text-sm" />
                <HereLine at={s.hereAt} className="mt-0.5 !text-sm" />
                {(s.popular || s.going > 0) && (
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm font-bold text-[var(--lk-green)]">
                    {s.popular && <span data-testid="popular-today">{plain(t.popularToday)}</span>}
                    {s.going > 0 && <span data-testid="going-today">{plain(fillNb(t.goingToday, { n: s.going }))}</span>}
                  </p>
                )}
              </div>
            </div>
            {s.photoUrl && <ShopFront url={s.photoUrl} name={s.name} className="lk-front" />}
          </section>
          <NearbyShopActions liveIds={s.aside ? null : deals.map((d) => d.id)} shop={shop} walkOn={walk} best={s.bestPercent} />
          <section className="space-y-2.5">
            <h2 className="lk-h2">{plain(deals.length === 1 ? t.productsOnDiscOne : fillNb(t.productsOnDiscMany, { n: deals.length }))}</h2>
            <div className="lk-grid">
              {deals.map((d, i) => <DealTile key={d.id} d={d} shop={shop} wide i={i} eager={i < 4} />)}
            </div>
            <p className="lk-small text-center">{t.confirmShop}</p>
            {report && <ReportProblem slug={s.slug} />}
          </section>
        </div>
      </NearbyShell>
    );
  return (
    <NearbyShell lang={lang} lookAt={lookAt}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    <div className="space-y-4">
      <section className="relative -mx-4 -mt-4 overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-700 px-4 pt-4 pb-5 text-white shadow-lg lg:mx-0 lg:mt-3 lg:rounded-[2rem] lg:px-10 lg:py-8">
        <span className="pointer-events-none absolute -top-20 -right-12 size-64 rounded-full bg-amber-400/25 blur-3xl" aria-hidden="true" />
        <span className="pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.09) 1px, transparent 1px)", backgroundSize: "18px 18px" }} />
        <Link prefetch={false} href="/nearby" data-nav="back" className="relative inline-block rounded-full bg-white/15 px-3 py-1.5 text-sm font-bold text-white ring-1 ring-white/25 hover:bg-white/25">{t.allShopsBack}</Link>
        <div className="relative mt-4 flex items-center gap-4">
          {s.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.logoUrl} alt="" className="size-[4.5rem] shrink-0 rounded-2xl bg-white object-cover shadow-md ring-2 ring-white" />
          ) : (
            <span className="grid size-[4.5rem] shrink-0 place-items-center rounded-2xl bg-white text-3xl font-black text-emerald-700 shadow-md ring-2 ring-white" aria-hidden="true">{Array.from(s.name)[0]?.toUpperCase() || "🏪"}</span>
          )}
          <div className="min-w-0">
            <h1 className="text-2xl leading-tight font-black tracking-tight lg:text-4xl">{s.name}</h1>
            <p className="text-sm font-medium text-emerald-100 lg:text-base">📍 {s.area}</p>
            <NearbyHours hours={s.hours} tone="dark" className="mt-1" />
            <HereLine at={s.hereAt} tone="dark" className="mt-1" />
          </div>
        </div>
        {s.address && <p className="relative mt-2 text-sm text-emerald-50/90">{s.address}</p>}
        {s.photoUrl && <ShopFront url={s.photoUrl} name={s.name} className="relative mt-3" />}
        <div className="relative mt-3 flex flex-wrap gap-2 text-xs font-extrabold">
          <span className="rounded-full bg-white/15 px-3 py-1 text-white ring-1 ring-white/25">{deals.length === 1 ? t.productsOnDiscOne : fillNb(t.productsOnDiscMany, { n: deals.length })}</span>
          {s.bestPercent != null && <span className="rounded-full bg-gradient-to-b from-amber-300 to-amber-400 px-3 py-1 text-emerald-950 shadow-sm">{fillNb(t.upTo, { n: s.bestPercent })}</span>}
          {s.popular && <span className="rounded-full bg-orange-500 px-3 py-1 text-white shadow-sm" data-testid="popular-today">{t.popularToday}</span>}
          {s.going > 0 && <span className="rounded-full bg-white/15 px-3 py-1 text-white ring-1 ring-white/25" data-testid="going-today">{fillNb(t.goingToday, { n: s.going })}</span>}
        </div>
      </section>
      <NearbyShopActions liveIds={s.aside ? null : deals.map((d) => d.id)} shop={shop} walkOn={walk} best={s.bestPercent} />
      <h2 className="pt-1 text-[19px] font-extrabold tracking-tight lg:text-2xl">{t.onDiscNow}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
        {deals.map((d, i) => (
          <DealTile key={d.id} d={d} shop={shop} wide i={i} eager={i < 4} />
        ))}
      </div>
      <p className="text-center text-xs text-stone-500">{t.confirmShop}</p>
      {report && <ReportProblem slug={s.slug} />}
    </div>
    </NearbyShell>
  );
}
