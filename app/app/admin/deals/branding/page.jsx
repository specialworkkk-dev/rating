import AdminPosterBrand from "@/components/AdminPosterBrand";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import { getPosterBrand } from "@/lib/posterBrand";
import { requirePagePerm } from "@/lib/session";

export const metadata = { title: "Poster badge · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** The "Nearby Deals" logo and line that go above the QR on the posters of shops the admin switched it on for. */
export default async function PosterBadgePage() {
  const me = await requirePagePerm("deals");
  const b = await getPosterBrand({ fresh: true });
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <h1 className="text-xl font-bold">Poster badge</h1>
      <AdminPosterBrand initial={{ text: b.text, raw: b.raw, logo: b.logo, custom: b.custom }} />
    </div>
  );
}
