import Link from "next/link";
import { notFound } from "next/navigation";
import NearbyShopActions from "@/components/NearbyShopActions";
import { ProductCard } from "@/components/NearbyDeal";
import { getShopDeals } from "@/lib/deals";
import { googleDirectionsUrl } from "@/lib/dealsCore";

export const dynamic = "force-dynamic"; // prices and dates must always be fresh

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const s = await getShopDeals(slug);
  return s ? { title: `${s.name} · Nearby Deals`, description: `${s.deals.length} product${s.deals.length === 1 ? "" : "s"} on discount at ${s.name}, ${s.area}.` } : { title: "Nearby Deals" };
}

export default async function NearbyShopPage({ params }) {
  const { slug } = await params;
  const s = await getShopDeals(slug);
  if (!s) notFound();
  const shop = { slug: s.slug, name: s.name, area: s.area };
  return (
    <div className="space-y-4">
      <Link href="/nearby" className="inline-block rounded-full bg-stone-200/70 px-3 py-1.5 text-sm font-medium text-stone-700">‹ All shops</Link>
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-700 via-sky-600 to-cyan-500 p-5 text-white shadow-md">
        <span className="pointer-events-none absolute -top-10 -right-8 size-40 rounded-full bg-white/10" aria-hidden="true" />
        <div className="relative flex items-center gap-4">
          {s.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.logoUrl} alt="" className="size-16 shrink-0 rounded-2xl bg-white object-cover shadow ring-2 ring-white/70" />
          ) : (
            <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white text-3xl font-extrabold text-sky-700 shadow" aria-hidden="true">{Array.from(s.name)[0]?.toUpperCase() || "🏪"}</span>
          )}
          <div className="min-w-0">
            <h1 className="text-2xl leading-tight font-extrabold">{s.name}</h1>
            <p className="text-sky-50">📍 {s.area}</p>
          </div>
        </div>
        {s.address && <p className="relative mt-2 text-sm text-sky-100">{s.address}</p>}
        <div className="relative mt-3 flex flex-wrap gap-2 text-xs font-bold">
          <span className="rounded-full bg-white/20 px-3 py-1">🏷️ {s.deals.length} product{s.deals.length === 1 ? "" : "s"} on discount</span>
          {s.bestPercent != null && <span className="rounded-full bg-red-600 px-3 py-1">Up to {s.bestPercent}% off</span>}
        </div>
      </section>
      <NearbyShopActions slug={s.slug} directionsUrl={googleDirectionsUrl(s)} phone={s.phone} name={s.name} area={s.area} best={s.bestPercent} />
      <h2 className="pt-1 text-lg font-extrabold">On discount now</h2>
      <div className="grid grid-cols-2 gap-3">
        {s.deals.map((d) => (
          <ProductCard key={d.id} d={d} shop={shop} />
        ))}
      </div>
      <p className="text-center text-xs text-stone-500">Prices and offers are set by the shop. Please confirm at the shop.</p>
    </div>
  );
}
