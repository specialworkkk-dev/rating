import { notFound } from "next/navigation";
import NearbyHome from "@/components/NearbyHome";
import { NB_LANGS } from "@/lib/nearbyLang";

// The home page, one saved copy per language. Customers only ever see the address /nearby: next.config.mjs sends each to the copy in the
// language they chose (or their phone's, else English).
export const revalidate = 1800; // = PAGE_SECONDS in lib/economyCore.js (must be a literal)
export const metadata = { alternates: { canonical: "/nearby" } }; // tell search engines the plain address is the real one

// None is made while the site is being built: that can't read the admin's switches, so after every release each language opened in the old look
// until somebody had visited it once. Each is made at its first visit, with the switches and the shops, and kept from then on.
export function generateStaticParams() {
  return [];
}

export default async function NearbyLangPage({ params }) {
  const { lang } = await params;
  if (!NB_LANGS.some((l) => l.id === lang)) notFound(); // (next.config.mjs already turns these away)
  return <NearbyHome lang={lang} />;
}
