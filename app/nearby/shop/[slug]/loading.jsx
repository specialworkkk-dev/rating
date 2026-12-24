import { ShopPageSkeleton } from "@/components/NbSkeleton";

/** Shown the moment a shop is tapped, while its page loads: the same shapes the page will have. */
export default function ShopLoading() {
  return (
    <div className="mx-auto max-w-xl px-4 py-4 lg:max-w-6xl lg:px-6">
      <ShopPageSkeleton />
    </div>
  );
}
