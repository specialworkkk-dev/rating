import { can } from "@/lib/permissions";

// The groups of admin pages that share one top-menu item (kept in one place so the menu and the tab rows agree).
// The Deals pages are many, so each carries a `group`: the page shows three short chips (Shops / Money / Customers)
// and only the pages of the chosen chip underneath. Pages of one group sit next to each other here.
export const DEALS_TABS = [
  { group: "Shops", groupIcon: "🏪", href: "/app/admin/deals", label: "Shops & limits", icon: "🏷️", perm: "deals" },
  { group: "Shops", groupIcon: "🏪", href: "/app/admin/deals/attention", label: "Needs attention", icon: "🚩", perm: "deals" },
  { group: "Shops", groupIcon: "🏪", href: "/app/admin/deals/new", label: "Add lari vendor", icon: "➕", perm: "deals" },
  { group: "Shops", groupIcon: "🏪", href: "/app/admin/deals/building", label: "Same building", icon: "🏢", perm: "deals" },
  { group: "Money", groupIcon: "💰", href: "/app/admin/deals/billing", label: "Billing", icon: "💳", perm: "deals_billing" },
  { group: "Money", groupIcon: "💰", href: "/app/admin/deals/overdue", label: "Overdue", icon: "⏰", perm: "deals_billing" },
  { group: "Money", groupIcon: "💰", href: "/app/admin/deals/payments", label: "Payments", icon: "🧾", perm: "deals_billing" },
  { group: "Money", groupIcon: "💰", href: "/app/admin/deals/boost", label: "Boost", icon: "🚀", perm: "deals_billing" },
  { group: "Customers", groupIcon: "👥", href: "/app/admin/deals/trending", label: "Trending", icon: "📈", perm: "deals" },
  { group: "Customers", groupIcon: "👥", href: "/app/admin/deals/behaviour", label: "Behaviour", icon: "🧭", perm: "deals" },
  { group: "Customers", groupIcon: "👥", href: "/app/admin/deals/reports", label: "Customer reports", icon: "🙋", perm: "deals" },
  { group: "Customers", groupIcon: "👥", href: "/app/admin/deals/promote", label: "Share the app", icon: "📣", perm: "deals" },
  { group: "Customers", groupIcon: "👥", href: "/app/admin/deals/ads", label: "Ads", icon: "📢", perm: "deals" },
  { group: "Customers", groupIcon: "👥", href: "/app/admin/deals/branding", label: "Poster badge", icon: "🏷️", perm: "deals" },
];
export const RBT_TABS = [
  { href: "/app/admin/token", label: "Token (RBT)", icon: "🪙", perm: "token" },
  { href: "/app/admin/coin", label: "Coin page", icon: "🌐", perm: "coin" },
];
export const SERVICES_TABS = [
  { href: "/app/admin/services", label: "Plans & usage", icon: "📊", perm: "services" },
  { href: "/app/admin/errors", label: "Errors", icon: "🐞", perm: "services" },
  { href: "/app/admin/queues", label: "Queues", icon: "🚦", perm: "services" },
];

/** The tabs of a group that this user may open (the permission is dropped: the list goes to a client component). */
export const visibleTabs = (user, tabs) => tabs.filter((t) => can(user, t.perm)).map(({ perm, ...t }) => t); // eslint-disable-line no-unused-vars
