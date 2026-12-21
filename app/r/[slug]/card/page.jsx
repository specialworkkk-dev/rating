import { notFound } from "next/navigation";
import LinkSource from "@/components/LinkSource";
import { INLINE_ICON } from "@/lib/inlineIcon";
import { getLinkCard } from "@/lib/linkCard";
import { cardDestination, defaultLine, LINK_CARD_STYLES } from "@/lib/linkCardCore";
import { SHOP_CACHE_SECONDS } from "@/lib/shopCache";
import { siteUrl } from "@/lib/site";

// The owner's optional link card. Pasted into WhatsApp / Telegram / Facebook this link shows as a
// picture card; whoever taps it lands on the shop's offers page or shop page (counted as "Link card").
// Never the rating page, and nothing here touches ratings or feedback.
export const revalidate = 3600; // = SHOP_CACHE_SECONDS (must be a literal)
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

const version = (c) => `${c.style}-${c.target}-${[...`${c.name}|${c.line}`].reduce((h, ch) => (h * 31 + ch.codePointAt(0)) >>> 0, 7).toString(36)}`;

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const c = await getLinkCard(slug);
  if (!c) return { title: "Not found", robots: { index: false, follow: false } };
  const base = await siteUrl();
  const text = c.line || defaultLine(c.target);
  const image = { url: `${base}/r/${c.slug}/card/image?v=${version(c)}`, width: 1200, height: 630, alt: c.name };
  return {
    title: c.name,
    robots: { index: false, follow: false },
    icons: { icon: INLINE_ICON },
    openGraph: { type: "website", siteName: c.name, title: c.name, description: text, images: [image] },
    twitter: { card: "summary_large_image", title: c.name, description: text, images: [image.url] },
  };
}

export default async function LinkCardPage({ params }) {
  const { slug } = await params;
  const c = await getLinkCard(slug);
  if (!c) notFound();
  const to = cardDestination(c.slug, c.target);
  const s = LINK_CARD_STYLES[c.style];
  // The whole card is the link. A person is sent on at once; link previews (which don't run scripts or follow
  // this refresh) read the picture and words from the page header above.
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-5">
      <meta httpEquiv="refresh" content={`0;url=${to}`} />
      <LinkSource slug={c.slug} />
      <a
        href={to}
        className="block w-full rounded-3xl p-8 text-center shadow-lg active:scale-[0.99]"
        style={{ background: `linear-gradient(135deg, ${s.from}, ${s.to})`, color: s.text }}
      >
        <span className="block text-2xl font-bold">{c.name}</span>
        <span className="mt-2 block text-base opacity-90">{c.line || defaultLine(c.target)}</span>
        <span className="mt-5 inline-block rounded-full px-5 py-2 text-sm font-semibold" style={{ background: s.chip, color: s.chipText }}>
          Tap to open →
        </span>
      </a>
    </main>
  );
}
