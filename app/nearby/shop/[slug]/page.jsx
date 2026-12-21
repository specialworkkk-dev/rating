import Link from "next/link";
import { notFound } from "next/navigation";
import NearbyShopActions from "@/components/NearbyShopActions";
import { Product } from "@/components/NearbyParts";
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
  return (
    <div className="space-y-4">
      <Link href="/nearby" className="inline-block rounded-full bg-stone-200/70 px-3 py-1.5 text-sm font-medium text-stone-700">‹ All shops</Link>
      <section className="space-y-1 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <h1 className="text-2xl font-extrabold">{s.name}</h1>
        <p className="text-stone-700">📍 {s.area}</p>
        {s.address && <p className="text-sm text-stone-500">{s.address}</p>}
      </section>
      <NearbyShopActions slug={s.slug} directionsUrl={googleDirectionsUrl(s)} phone={s.phone} />
      <h2 className="pt-1 text-lg font-bold">On discount now</h2>
      <div className="grid grid-cols-2 gap-3">
        {s.deals.map((d) => (
          <div key={d.id} className="rounded-3xl bg-white p-3 shadow-sm ring-1 ring-stone-200">
            <Product d={d} />
          </div>
        ))}
      </div>
      <p className="text-center text-xs text-stone-500">Prices and offers are set by the shop. Please confirm at the shop.</p>
    </div>
  );
}
