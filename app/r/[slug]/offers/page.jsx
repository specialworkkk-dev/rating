import { notFound } from "next/navigation";
import FollowOffers from "@/components/FollowOffers";
import ShopHeader from "@/components/ShopHeader";
import ShopVisitCard from "@/components/ShopVisitCard";
import SocialFollow from "@/components/SocialFollow";
import { BRAND } from "@/lib/brand";
import { INLINE_ICON } from "@/lib/inlineIcon";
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
  return {
    title: shop ? `Offers from ${shop.name}` : "Not found",
    robots: { index: false, follow: false },
    icons: { icon: INLINE_ICON },
    ...(shop?.offers
      ? { manifest: `/r/${shop.slug}/manifest.webmanifest`, appleWebApp: { capable: true, title: shop.name, statusBarStyle: "default" } }
      : {}),
  };
}

export default async function FollowPage({ params }) {
  const { slug } = await params;
  const shop = await getPublicShop(slug);
  if (!shop) notFound();

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-10 pb-8">
      <ShopHeader name={shop.name} logoUrl={shop.logoUrl} />
      {shop.offers ? (
        <>
          <FollowOffers slug={shop.slug} shopName={shop.name} whatsappAlways />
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
