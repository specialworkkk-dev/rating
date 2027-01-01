import LkUnsure from "@/components/look/LkUnsure";
import { Bone, CardBones, LoadingLabel } from "@/components/Skeleton";

/** Shown at once on a lari wala's other tabs (QR, poster, boost) while the screen is fetched. */
export default function DealsLoading() {
  return (
    <>
    <LkUnsure />
    <div className="lk-only" aria-busy="true"><div className="lk"><div className="lk-head"><div className="lk-head-in"><span className="lk-logo" /></div></div></div></div>
    <main className="lk-never mx-auto max-w-2xl space-y-5 px-4 py-6" aria-busy="true">
      <LoadingLabel />
      <Bone className="h-8 w-48" />
      <Bone className="h-11 w-full rounded-2xl" />
      <CardBones className="space-y-3">
        <Bone className="h-5 w-40" />
        <Bone className="h-3 w-full" />
        <Bone className="h-64 w-full" />
      </CardBones>
    </main>
    </>
  );
}
