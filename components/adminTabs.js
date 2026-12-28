import { can } from "@/lib/permissions";

// The groups of admin pages that share one top-menu item (kept in one place so the menu and the tab rows agree).
export const DEALS_TABS = [
  { href: "/app/admin/deals", label: "Shops & limits", icon: "🏷️", perm: "deals" },
  { href: "/app/admin/deals/attention", label: "Needs attention", icon: "🚩", perm: "deals" },
  { href: "/app/admin/deals/new", label: "Add lari vendor", icon: "➕", perm: "deals" },
  { href: "/app/admin/deals/building", label: "Same building", icon: "🏢", perm: "deals" },
  { href: "/app/admin/deals/billing", label: "Billing", icon: "💳", perm: "deals_billing" },
  { href: "/app/admin/deals/overdue", label: "Overdue", icon: "⏰", perm: "deals_billing" },
  { href: "/app/admin/deals/trending", label: "Trending", icon: "📈", perm: "deals" },
  { href: "/app/admin/deals/promote", label: "Share the app", icon: "📣", perm: "deals" },
  { href: "/app/admin/deals/ads", label: "Ads", icon: "📢", perm: "deals" },
  { href: "/app/admin/deals/boost", label: "Boost", icon: "🚀", perm: "deals_billing" },
  { href: "/app/admin/deals/branding", label: "Poster badge", icon: "🏷️", perm: "deals" },
];
export const RBT_TABS = [
  { href: "/app/admin/token", label: "Token (RBT)", icon: "🪙", perm: "token" },
  { href: "/app/admin/coin", label: "Coin page", icon: "🌐", perm: "coin" },
];

/** The tabs of a group that this user may open (the permission is dropped: the list goes to a client component). */
export const visibleTabs = (user, tabs) => tabs.filter((t) => can(user, t.perm)).map(({ perm, ...t }) => t); // eslint-disable-line no-unused-vars
