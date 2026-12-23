import Link from "next/link";

/**
 * Shown on a shop's products-only link only when the admin has switched the rating-QR page on for that shop:
 * two tabs, Products and Rating QR. Without it the owner sees one page and no tabs.
 */
export default function DealsTabs({ slug, active, products, qr }) {
  const tab = (on) => `flex-1 rounded-xl px-3 py-2 text-center text-sm font-semibold ${on ? "bg-white text-sky-800 shadow-sm" : "text-stone-600"}`;
  return (
    <nav aria-label="Pages" className="flex gap-1 rounded-2xl bg-stone-200/70 p-1">
      <Link href={`/deals/${slug}`} replace aria-current={active === "products" ? "page" : undefined} className={tab(active === "products")}>🏷️ {products}</Link>
      <Link href={`/deals/${slug}/qr`} replace aria-current={active === "qr" ? "page" : undefined} className={tab(active === "qr")} data-testid="tab-qr">🔳 {qr}</Link>
    </nav>
  );
}
