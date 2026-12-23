import { Bone, CardBones, LoadingLabel } from "@/components/Skeleton";

/** Shown instantly while this admin page loads: a title and one card. */
export default function AdminSimpleLoading() {
  return (
    <div className="mx-auto max-w-2xl space-y-4" aria-busy="true">
      <LoadingLabel />
      <Bone className="h-7 w-56" />
      <CardBones className="space-y-3">
        <Bone className="h-5 w-40" />
        <Bone className="h-10 w-full rounded-xl" />
        <Bone className="h-10 w-full rounded-xl" />
        <Bone className="h-10 w-32 rounded-xl" />
      </CardBones>
    </div>
  );
}
