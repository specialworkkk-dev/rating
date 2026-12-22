import Link from "next/link";

export default function NearbyNotFound() {
  return (
    <div className="space-y-3 rounded-3xl bg-white px-5 py-10 text-center shadow-sm ring-1 ring-stone-200">
      <p className="text-4xl" aria-hidden="true">🏷️</p>
      <h1 className="text-xl font-bold">No discounts here right now</h1>
      <p className="text-sm text-stone-600">This shop has no products on discount at the moment, or the link is old.</p>
      <Link href="/nearby" className="inline-block rounded-2xl bg-emerald-700 px-5 py-3 font-bold text-white">See other shops</Link>
    </div>
  );
}
