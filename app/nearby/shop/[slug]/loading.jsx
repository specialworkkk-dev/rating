/** Shown the moment a shop is tapped, while its page loads: the header and buttons are already in place. */
export default function ShopLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-8 w-24 animate-pulse rounded-full bg-stone-200/80 motion-reduce:animate-none" />
      <div className="h-36 animate-pulse rounded-3xl bg-amber-200/80 motion-reduce:animate-none" />
      <div className="h-14 animate-pulse rounded-2xl bg-amber-100 motion-reduce:animate-none" />
      <div className="grid grid-cols-[1fr_1fr_auto] gap-2.5">
        <div className="h-12 animate-pulse rounded-2xl bg-stone-200/80 motion-reduce:animate-none" />
        <div className="h-12 animate-pulse rounded-2xl bg-stone-200/80 motion-reduce:animate-none" />
        <div className="h-12 w-14 animate-pulse rounded-2xl bg-stone-200/80 motion-reduce:animate-none" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-60 animate-pulse rounded-3xl bg-stone-200/70 motion-reduce:animate-none" />
        ))}
      </div>
    </div>
  );
}
