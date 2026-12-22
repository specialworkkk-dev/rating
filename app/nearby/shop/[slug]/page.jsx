import Link from "next/link";
import { notFound } from "next/navigation";
import NearbyShopActions from "@/components/NearbyShopActions";
import { DealTile } from "@/components/NearbyDeal";
import ShopFront from "@/components/ShopFront";
import { getShopDeals } from "@/lib/deals";
import { googleDirectionsUrl } from "@/lib/dealsCore";
import { rankShops } from "@/lib/nearbyRank";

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
  const shop = { slug: s.slug, name: s.name, area: s.area, address: s.address, phone: s.phone, logoUrl: s.logoUrl, photoUrl: s.photoUrl, lat: s.lat, lng: s.lng, distanceKm: null };
  const deals = rankShops([s])[0].deals; // daily essentials first
  return (
    <div className="space-y-4">
      <section className="relative -mx-4 -mt-4 overflow-hidden rounded-b-[2rem] bg-gradient-to-b from-amber-300 via-amber-200 to-yellow-50 px-4 pt-4 pb-5 shadow-sm">
        <span className="pointer-events-none absolute -top-14 -right-10 size-48 rounded-full bg-white/30" aria-hidden="true" />
        <Link href="/nearby" className="relative inline-block rounded-full bg-white/70 px-3 py-1.5 text-sm font-bold text-stone-800 shadow-sm">‹ All shops</Link>
        <div className="relative mt-4 flex items-center gap-4">
          {s.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.logoUrl} alt="" className="size-[4.5rem] shrink-0 rounded-2xl bg-white object-cover shadow-md ring-2 ring-white" />
          ) : (
            <span className="grid size-[4.5rem] shrink-0 place-items-center rounded-2xl bg-white text-3xl font-black text-emerald-700 shadow-md ring-2 ring-white" aria-hidden="true">{Array.from(s.name)[0]?.toUpperCase() || "🏪"}</span>
          )}
          <div className="min-w-0">
            <h1 className="text-2xl leading-tight font-black tracking-tight text-stone-900">{s.name}</h1>
            <p className="text-sm font-medium text-stone-700">📍 {s.area}</p>
          </div>
        </div>
        {s.address && <p className="relative mt-2 text-sm text-stone-700">{s.address}</p>}
        {s.photoUrl && <ShopFront url={s.photoUrl} name={s.name} className="relative mt-3" />}
        <div className="relative mt-3 flex flex-wrap gap-2 text-xs font-extrabold">
          <span className="rounded-full bg-white/80 px-3 py-1 text-stone-800 shadow-sm">🏷️ {deals.length} product{deals.length === 1 ? "" : "s"} on discount</span>
          {s.bestPercent != null && <span className="rounded-full bg-blue-600 px-3 py-1 text-white shadow-sm">Up to {s.bestPercent}% off</span>}
        </div>
      </section>
      <NearbyShopActions slug={s.slug} directionsUrl={googleDirectionsUrl(s)} phone={s.phone} name={s.name} area={s.area} best={s.bestPercent} />
      <h2 className="pt-1 text-[19px] font-extrabold tracking-tight">On discount now</h2>
      <div className="grid grid-cols-2 gap-x-3 gap-y-5">
        {deals.map((d, i) => (
          <DealTile key={d.id} d={d} shop={shop} wide i={i} />
        ))}
      </div>
      <p className="text-center text-xs text-stone-500">Prices and offers are set by the shop. Please confirm at the shop.</p>
    </div>
  );
}
