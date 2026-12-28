import Link from "next/link";
import TabPending from "./TabPending";

export const SHOP_TABS = [
  { key: "overview", label: "Overview", icon: "📊" },
  { key: "plan", label: "Plan", icon: "💳" },
  { key: "owner", label: "Owner", icon: "👤" },
  { key: "qr", label: "Rating QR", icon: "🔳" },
  { key: "lari", label: "Deals", icon: "🏷️" },
  { key: "danger", label: "Danger", icon: "⚠️" },
];

/** The tab bar of one shop's admin page. Each tab is its own address (?tab=…), so it can be bookmarked and only that tab's data is loaded. */
export default function ShopTabs({ shopId, active, allowed = null, alerts = {} }) {
  const tabs = allowed ? SHOP_TABS.filter((t) => allowed.includes(t.key)) : SHOP_TABS;
  if (tabs.length < 2) return null; // one tab only: nothing to switch between
  return (
    <nav aria-label="Shop sections" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
      <ul className="flex w-max min-w-full gap-1 max-sm:grid max-sm:w-full max-sm:grid-cols-3 rounded-2xl bg-stone-200/60 p-1 text-sm">
        {tabs.map((t) => (
          <li key={t.key} className="flex-1">
            <Link
              href={`/app/admin/shops/${shopId}?tab=${t.key}`}
              replace
              scroll={false}
              aria-current={active === t.key ? "page" : undefined}
              data-testid={`tab-${t.key}`}
              className={`relative flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-medium whitespace-nowrap ${active === t.key ? "bg-white text-ink shadow-sm" : "text-stone-600 hover:text-ink"} ${t.key === "danger" && active !== t.key ? "text-red-700/80" : ""}`}
            >
              <span aria-hidden="true">{t.icon}</span>
              {t.label}
              <TabPending />
              {alerts[t.key] ? <span className="size-2 rounded-full bg-red-600" aria-label="needs attention" /> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
