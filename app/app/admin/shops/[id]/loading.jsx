import { Bone, CardBones, LoadingLabel } from "@/components/Skeleton";

export default function AdminShopLoading() {
  return (
    <div className="mx-auto max-w-2xl space-y-4" aria-busy="true">
      <LoadingLabel />
      <Bone className="h-4 w-20" />
      <CardBones className="space-y-3">
        <Bone className="h-7 w-56" />
        <Bone className="h-3 w-48" />
        <Bone className="h-9 w-full rounded-xl" />
      </CardBones>
      <Bone className="h-11 w-full rounded-2xl" />
      {[0, 1].map((i) => (
        <CardBones key={i} className="space-y-3">
          <Bone className="h-5 w-40" />
          <Bone className="h-3 w-full" />
          <Bone className="h-3 w-3/4" />
        </CardBones>
      ))}
    </div>
  );
}
