/**
 * Loading placeholders with the exact shape of the real cards (same widths, photo ratio, text lines), so nothing jumps
 * when the real thing arrives. Plain markup: usable from server and client components.
 */
const bar = (w, h = "h-3") => <span className={`nb-sk block ${h} ${w}`} />;

/** A product card, as DealTile draws it. */
export function TileSkeleton({ wide = false }) {
  return (
    <div className={`flex flex-col rounded-2xl bg-white p-2 shadow-sm ring-1 ring-stone-200 ${wide ? "w-full" : "w-[11.75rem] shrink-0 lg:w-auto"}`}>
      <span className="nb-sk block aspect-[4/5] rounded-xl" />
      <span className="mt-2 block space-y-1.5">
        {bar("w-14", "h-3.5")}
        {bar("w-full", "h-3.5")}
        {bar("w-3/4", "h-3.5")}
      </span>
      <span className="mt-3 flex items-end justify-between">
        {bar("w-16", "h-5")}
        <span className="nb-sk block h-9 w-16 rounded-lg" />
      </span>
    </div>
  );
}

/** A shop card, as ShopCard draws it: logo, name, area, then a row of product photos. */
export function ShopCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200">
      <div className="flex items-center gap-3 p-3.5">
        <span className="nb-sk block size-12 shrink-0 rounded-xl" />
        <span className="block flex-1 space-y-2">
          {bar("w-2/3", "h-4")}
          {bar("w-1/2", "h-3")}
        </span>
      </div>
      <div className="flex gap-2.5 overflow-hidden px-3.5 pb-3">
        {[0, 1, 2].map((i) => (
          <span key={i} className="block w-[9.75rem] shrink-0 lg:w-44">
            <span className="nb-sk block aspect-[4/5] rounded-xl" />
            <span className="mt-2 block space-y-1.5">
              {bar("w-full", "h-3.5")}
              {bar("w-12", "h-4")}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

const noScrollbar = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

/** The home page while the list loads: the highlight cards, the category tiles, a product strip and two shop cards. */
export function HomeSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true" data-testid="home-skeleton">
      <div className={`-mx-4 flex gap-3 overflow-hidden px-4 lg:mx-0 lg:grid lg:grid-cols-4 lg:px-0 ${noScrollbar}`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="nb-sk block h-[6.6rem] w-40 shrink-0 rounded-2xl lg:w-auto" />
        ))}
      </div>
      <div className="space-y-2.5">
        {bar("w-40", "h-5")}
        <div className="-mx-4 grid auto-cols-[4.9rem] grid-flow-col grid-rows-2 gap-x-2.5 gap-y-3 overflow-hidden px-4 lg:mx-0 lg:flex lg:flex-wrap lg:px-0">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
            <span key={i} className="flex flex-col items-center gap-1 lg:w-24">
              <span className="nb-sk block size-[4.4rem] rounded-2xl lg:size-24" />
              {bar("w-12", "h-2.5")}
            </span>
          ))}
        </div>
      </div>
      <div className="space-y-2.5">
        {bar("w-48", "h-5")}
        <div className="-mx-4 flex gap-3 overflow-hidden px-4 lg:mx-0 lg:grid lg:grid-cols-5 lg:gap-4 lg:px-0">
          {[0, 1, 2, 3, 4].map((i) => (
            <TileSkeleton key={i} />
          ))}
        </div>
      </div>
      <div className="space-y-3">
        {bar("w-32", "h-5")}
        <div className="grid gap-3.5 lg:grid-cols-2 lg:gap-5">
          <ShopCardSkeleton />
          <ShopCardSkeleton />
        </div>
      </div>
    </div>
  );
}

/** The Saved tab while the list loads. */
export function SavedSkeleton() {
  return (
    <div className="space-y-3" aria-hidden="true" data-testid="saved-skeleton">
      {[0, 1].map((i) => (
        <div key={i} className="flex gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200">
          <span className="nb-sk block aspect-square w-28 shrink-0 rounded-xl" />
          <span className="block flex-1 space-y-2 pt-1">
            {bar("w-full", "h-4")}
            {bar("w-2/3", "h-4")}
            {bar("w-20", "h-6")}
            {bar("w-1/2", "h-3")}
          </span>
        </div>
      ))}
    </div>
  );
}

/** A shop's own page while it loads: back button, the shop banner, the action buttons and a grid of products. */
export function ShopPageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-hidden="true" data-testid="shop-skeleton">
      <span className="nb-sk block h-9 w-24 rounded-full" />
      <span className="nb-sk block h-36 rounded-3xl" />
      <span className="nb-sk block h-14 rounded-2xl" />
      <div className="grid grid-cols-[1fr_1fr_auto] gap-2.5">
        <span className="nb-sk block h-12 rounded-2xl" />
        <span className="nb-sk block h-12 rounded-2xl" />
        <span className="nb-sk block h-12 w-14 rounded-2xl" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <TileSkeleton key={i} wide />
        ))}
      </div>
    </div>
  );
}
