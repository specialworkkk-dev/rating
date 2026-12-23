import { Bone, CardBones, LoadingLabel } from "@/components/Skeleton";

export default function AdminTeamLoading() {
  return (
    <div className="mx-auto max-w-2xl space-y-4" aria-busy="true">
      <LoadingLabel />
      <Bone className="h-7 w-32" />
      <Bone className="h-10 w-56 rounded-xl" />
      {[0, 1].map((i) => (
        <CardBones key={i} className="space-y-3">
          <Bone className="h-5 w-40" />
          <Bone className="h-3 w-56" />
          <Bone className="h-6 w-full" />
        </CardBones>
      ))}
    </div>
  );
}
