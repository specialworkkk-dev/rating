import { notFound } from "next/navigation";
import MenuView from "@/components/MenuView";
import { BRAND } from "@/lib/brand";
import { INLINE_ICON } from "@/lib/inlineIcon";
import { getAddonFlags } from "@/lib/shopAddons";
import { getShopPageData, SHOP_PAGE_SECONDS } from "@/lib/shopPage";
import { accentOf } from "@/lib/shopPageCore";
import { getPublicShop } from "@/lib/shopCache";

// The digital menu a table QR opens. Only for shops with the Shop page add-on;
// nothing here asks for ratings or reviews.
export const revalidate = 300; // = SHOP_PAGE_SECONDS (must be a literal)
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const shop = await getPublicShop(slug);
  return { title: shop ? `Menu · ${shop.name}` : "Not found", robots: { index: false, follow: false }, icons: { icon: INLINE_ICON } };
}

export default async function MenuPage({ params }) {
  const { slug } = await params;
  const shop = await getPublicShop(slug);
  if (!shop) notFound();
  const flags = await getAddonFlags(slug);
  const data = flags.shopPage ? await getShopPageData(slug, shop.id) : null;
  const page = data?.page;
  const accent = accentOf(page?.accent);

  if (!page?.menuPublished) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-5 text-center">
        <p className="text-4xl" aria-hidden="true">
          🍽️
        </p>
        <h1 className="mt-3 text-xl font-semibold">The menu isn’t available right now</h1>
        <p className="mt-2 text-muted">Please ask at {shop.name}. Thank you!</p>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-dvh max-w-md px-5 pb-10">
      <header className="-mx-5 px-5 pt-10 pb-6 text-center text-white" style={{ background: `linear-gradient(160deg, ${accent.deep}, ${accent.main})` }}>
        {shop.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shop.logoUrl} alt="" width={64} height={64} className="mx-auto mb-3 size-16 rounded-2xl object-cover ring-2 ring-white/70" />
        )}
        <h1 className="text-2xl font-bold tracking-tight">{shop.name}</h1>
        <p className="mt-1 text-sm tracking-[0.2em] text-white/80 uppercase">Menu</p>
      </header>
      <MenuView sections={page.sections} accent={accent} />
      <p className="pt-10 text-center text-xs text-stone-400">
        Prices may change · Powered by {BRAND.name}
        {page.published && flags.shopPage && (
          <>
            {" "}
            ·{" "}
            <a href={`/r/${shop.slug}/shop`} className="underline">
              About {shop.name}
            </a>
          </>
        )}
      </p>
    </main>
  );
}

if (revalidate !== SHOP_PAGE_SECONDS) throw new Error("revalidate must equal SHOP_PAGE_SECONDS");
