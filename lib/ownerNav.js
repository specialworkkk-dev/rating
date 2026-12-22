import { tr } from "@/lib/ownerLang";

/** The owner's sections, for the header tabs (an icon and a word each, in the owner's language). */
export function ownerLinks(unread = 0, extras = {}, lang = "en") {
  const t = tr(lang);
  return [
    // `short`: the name in the phone tab bar, where four tabs share the width.
    { href: "/app/dashboard", label: t.home, short: t.home, icon: "🏠", exact: true, activeFor: ["/app/dashboard/deals", "/app/dashboard/posters", "/app/dashboard/password"] },
    { href: "/app/dashboard/ratings", label: t.daily, short: t.dailyShort, icon: "⭐" },
    { href: "/app/dashboard/feedback", label: t.feedback, short: t.feedback, icon: "💬", badge: unread },
    { href: "/app/dashboard/offers", label: t.offers, short: t.offers, icon: "🎁" },
    // Only for shops that have the Shop page add-on.
    ...(extras.shopPage ? [{ href: "/app/dashboard/shop", label: t.shopShort, short: t.shopShort, icon: "🏪" }] : []),
  ];
}
