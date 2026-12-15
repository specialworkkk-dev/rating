import { notFound } from "next/navigation";
import FollowOffers from "@/components/FollowOffers";
import LinkSource from "@/components/LinkSource";
import ShopHeader from "@/components/ShopHeader";
import WheelCard from "@/components/WheelCard";
import ShopVisitCard from "@/components/ShopVisitCard";
import SocialFollow from "@/components/SocialFollow";
import { BRAND } from "@/lib/brand";
import { INLINE_ICON } from "@/lib/inlineIcon";
import { getShareImage } from "@/lib/offerShare";
import { getAddonFlags } from "@/lib/shopAddons";
import { getPublicShop, SHOP_CACHE_SECONDS } from "@/lib/shopCache";

// Where the QR on an offer poster leads: follow the shop's offers, nothing else.
// On purpose there are no stars, no review request and no Google button here,
// so a poster with an offer on it never points customers at a review.
export const revalidate = 3600; // = SHOP_CACHE_SECONDS (must be a literal)
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const shop = await getPublicShop(slug);
  // The picture and words shown when this link is shared on Facebook / WhatsApp.
  const shareImage = shop?.offers ? (await getShareImage(slug)) || shop.logoUrl : null;
  const image = typeof shareImage === "string" && /^https:\/\//.test(shareImage) ? shareImage : null;
  return {
    title: shop ? `Offers from ${shop.name}` : "Not found",
    robots: { index: false, follow: false },
    icons: { icon: INLINE_ICON },
    ...(shop?.offers
      ? {
          openGraph: {
            type: "website",
            siteName: shop.name,
            title: `Offers from ${shop.name}`,
            description: `Follow ${shop.name} to get their latest offers. Get directions or call the shop.`,
            ...(image ? { images: [{ url: image }] } : {}),
          },
        }
      : {}),
    ...(shop?.offers
      ? { manifest: `/r/${shop.slug}/manifest.webmanifest`, appleWebApp: { capable: true, title: shop.name, statusBarStyle: "default" } }
      : {}),
  };
}

export default async function FollowPage({ params }) {
  const { slug } = await params;
  const shop = await getPublicShop(slug);
  if (!shop) notFound();
  // Spin & Win (premium): only for shops that have it; the wheel itself loads in the browser.
  const flags = shop.offers ? await getAddonFlags(slug) : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-10 pb-8">
      <ShopHeader name={shop.name} logoUrl={shop.logoUrl} />
      {shop.offers ? (
        <>
          <LinkSource slug={shop.slug} />
          <FollowOffers slug={shop.slug} shopName={shop.name} whatsappAlways />
          {flags?.wheel && <WheelCard slug={shop.slug} shopName={shop.name} />}
          <ShopVisitCard shopName={shop.name} mapsUrl={shop.mapsUrl} phone={shop.publicPhone} />
          <SocialFollow instagramUrl={shop.instagramUrl} facebookUrl={shop.facebookUrl} />
        </>
      ) : (
        <section className="mt-10 rounded-3xl bg-white px-6 py-10 text-center shadow-sm ring-1 ring-stone-200">
          <h2 className="text-xl font-semibold">Offers aren’t available right now</h2>
          <p className="mt-2 text-muted">{shop.name} isn’t sending offers at the moment. Thank you for visiting!</p>
        </section>
      )}
      <p className="mt-auto pt-10 text-center text-xs text-stone-400">
        Powered by {BRAND.name} ·{" "}
        <a href="/privacy" className="underline">
          Privacy
        </a>
      </p>
    </main>
  );
}

if (revalidate !== SHOP_CACHE_SECONDS) throw new Error("revalidate must equal SHOP_CACHE_SECONDS");
