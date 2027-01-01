import Link from "next/link";
import LkMark from "@/components/look/LkMark";
import TabPending from "./TabPending";

/**
 * Shown on a shop's products-only link when the admin has switched on at least one extra page for that shop:
 * Products, then the Rating QR (or ratings) page and/or the Shop poster page. Without any extra page the owner sees one page and no tabs.
 * `qr` / `poster` / `boost` are the tab labels; leave one out (null) to hide that tab.
 */
export default function DealsTabs({ slug, active, products, qr = null, poster = null, boost = null }) {
  // (four tabs must still fit a small phone: each may shrink, and a long label takes two lines)
  const tab = (on) => `relative min-w-0 flex-1 rounded-xl px-1.5 py-2 text-center text-[13px] leading-tight font-semibold sm:px-3 sm:text-sm ${on ? "bg-white text-sky-800 shadow-sm" : "text-stone-600"}`;
  return (
    <nav aria-label="Pages" className="flex gap-1 rounded-2xl bg-stone-200/70 p-1">
      <LkMark on={false} watch={false} />
      <Link href={`/deals/${slug}`} replace aria-current={active === "products" ? "page" : undefined} className={tab(active === "products")}>🏷️ {products}<TabPending /></Link>
      {qr && <Link href={`/deals/${slug}/qr`} replace aria-current={active === "qr" ? "page" : undefined} className={tab(active === "qr")} data-testid="tab-qr">🔳 {qr}<TabPending /></Link>}
      {poster && <Link href={`/deals/${slug}/poster`} replace aria-current={active === "poster" ? "page" : undefined} className={tab(active === "poster")} data-testid="tab-poster">🔥 {poster}<TabPending /></Link>}
      {boost && <Link href={`/deals/${slug}/boost`} replace aria-current={active === "boost" ? "page" : undefined} className={tab(active === "boost")} data-testid="tab-boost">🚀 {boost}<TabPending /></Link>}
    </nav>
  );
}
