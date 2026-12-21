import Link from "next/link";
import NearbyPromo from "@/components/NearbyPromo";
import { connectDB } from "@/lib/db";
import { requirePageRole } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import Shop from "@/models/Shop";

export const metadata = { title: "Share the Deals app · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** The admin makes an advertisement picture (with a QR code and the link) for the Nearby Deals app, and sends it. */
export default async function PromotePage() {
  await requirePageRole("admin");
  await connectDB();
  const origin = await siteUrl();
  const shops = await Shop.find({ dealsLimit: { $gt: 0 }, "dealsLocation.lat": { $exists: true } })
    .select("name slug dealsLocation.area")
    .sort({ name: 1 })
    .limit(500)
    .lean();
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/app/admin/deals" className="rounded-full bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-200">‹ Deals</Link>
        <h1 className="text-xl font-bold">Share the Deals app</h1>
      </div>
      <NearbyPromo origin={origin} shops={shops.map((s) => ({ slug: s.slug, name: s.name, area: s.dealsLocation?.area || "" }))} />
    </div>
  );
}
