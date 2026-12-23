import { Bone, CardBones, LoadingLabel } from "@/components/Skeleton";

/** Shown instantly while a Deals page (shops & limits, billing, share the app) loads: the tab row, a rules card and a table. */
export default function AdminDealsLoading() {
  return (
    <div className="space-y-5" aria-busy="true">
      <LoadingLabel />
      <Bone className="h-11 w-full rounded-2xl" />
      <CardBones className="space-y-3">
        <Bone className="h-5 w-48" />
        <div className="flex gap-3">
          <Bone className="h-10 w-28 rounded-xl" />
          <Bone className="h-10 w-28 rounded-xl" />
        </div>
      </CardBones>
      <CardBones className="space-y-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-4">
            <Bone className="h-5 w-40" />
            <Bone className="hidden h-9 w-20 sm:block" />
            <Bone className="hidden h-9 w-20 sm:block" />
            <Bone className="ml-auto h-8 w-24" />
          </div>
        ))}
      </CardBones>
    </div>
  );
}
