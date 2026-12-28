import NearbyHome from "@/components/NearbyHome";

// The home page in Hindi and Gujarati. Reached through a rewrite from /nearby (see next.config.mjs), never linked directly.
export const revalidate = 1800; // = PAGE_SECONDS in lib/economyCore.js (must be a literal)
export const dynamicParams = false;
// The same page as /nearby in another language: tell search engines the plain address is the real one.
export const metadata = { alternates: { canonical: "/nearby" } };

export function generateStaticParams() {
  return [{ lang: "hi" }, { lang: "gu" }];
}

export default async function NearbyLangPage({ params }) {
  const { lang } = await params;
  return <NearbyHome lang={lang} />;
}
