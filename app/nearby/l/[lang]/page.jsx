import NearbyHome from "@/components/NearbyHome";

// The home page in Hindi and Gujarati. Reached through a rewrite from /nearby (see next.config.mjs), never linked directly.
export const revalidate = 30;
export const dynamicParams = false;

export function generateStaticParams() {
  return [{ lang: "hi" }, { lang: "gu" }];
}

export default async function NearbyLangPage({ params }) {
  const { lang } = await params;
  return <NearbyHome lang={lang} />;
}
