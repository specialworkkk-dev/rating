import { Bone, CardBones, LoadingLabel } from "@/components/Skeleton";

/** Shown instantly while an RBT page loads: the tab row, a title and a few cards. */
export default function AdminRbtLoading() {
  return (
    <div className="space-y-5" aria-busy="true">
      <LoadingLabel />
      <Bone className="h-11 w-full rounded-2xl" />
      <div className="space-y-2">
        <Bone className="h-7 w-64" />
        <Bone className="h-3 w-full max-w-md" />
      </div>
      {[0, 1, 2].map((i) => (
        <CardBones key={i} className="space-y-3">
          <Bone className="h-5 w-40" />
          <Bone className="h-3 w-full" />
          <Bone className="h-3 w-2/3" />
        </CardBones>
      ))}
    </div>
  );
}
