// Loading placeholders in the shapes of the new look, so nothing jumps when the real thing arrives. Plain markup, usable anywhere.
const Bar = ({ className }) => <span className={`nb-sk block ${className}`} />;

const Tile = ({ wide = false }) => (
  <span className={`lk-card block p-1.5 pb-3 ${wide ? "w-full" : "w-[9.75rem] shrink-0"}`}>
    <Bar className="aspect-square !rounded-[13px]" />
    <Bar className="mx-1 mt-3 h-4 w-4/5" />
    <Bar className="mx-1 mt-3 h-7 w-20" />
  </span>
);

const Shop = () => (
  <span className="lk-card block overflow-hidden">
    <span className="lk-shop-top">
      <Bar className="size-13 shrink-0 !rounded-[13px]" />
      <span className="block flex-1 space-y-2"><Bar className="h-4 w-2/3" /><Bar className="h-3 w-1/2" /></span>
    </span>
    <span className="flex gap-2.5 overflow-hidden px-3.5">
      {[0, 1, 2].map((i) => <span key={i} className="block w-30 shrink-0"><Bar className="aspect-square !rounded-[13px]" /><Bar className="mt-2 h-6 w-16" /></span>)}
    </span>
    <span className="lk-acts"><Bar className="h-12 !rounded-[14px]" /><Bar className="h-12 !rounded-[14px]" /></span>
  </span>
);

export function LkHomeSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true" data-testid="home-skeleton">
      <div className="-mx-4 flex gap-2.5 overflow-hidden px-4 lg:mx-0 lg:px-0">{[0, 1, 2, 3, 4].map((i) => <Tile key={i} />)}</div>
      <div className="lk-shops grid gap-3"><Shop /><Shop /></div>
    </div>
  );
}

export function LkSavedSkeleton() {
  return (
    <div className="space-y-3" aria-hidden="true" data-testid="saved-skeleton">
      {[0, 1].map((i) => (
        <span key={i} className="lk-card flex gap-3 p-2.5">
          <Bar className="aspect-square w-28 shrink-0 !rounded-[13px]" />
          <span className="block flex-1 space-y-2.5 pt-1"><Bar className="h-4 w-full" /><Bar className="h-7 w-24" /><Bar className="h-3 w-1/2" /></span>
        </span>
      ))}
    </div>
  );
}

/** A shop's page while it loads, with the green top bar the frame will have. */
export function LkShopSkeleton() {
  return (
    <div className="lk" aria-busy="true" data-testid="shop-skeleton">
      <div className="lk-head"><div className="lk-head-in"><span className="lk-logo" /></div></div>
      <div className="mx-auto max-w-xl space-y-5 px-4 py-4 lg:max-w-6xl lg:px-6" aria-hidden="true">
        <span className="flex items-center gap-3"><Bar className="size-16 shrink-0 !rounded-[13px]" /><span className="block flex-1 space-y-2"><Bar className="h-6 w-2/3" /><Bar className="h-4 w-1/2" /></span></span>
        <div className="lk-grid">{[0, 1, 2, 3].map((i) => <Tile key={i} wide />)}</div>
      </div>
    </div>
  );
}
