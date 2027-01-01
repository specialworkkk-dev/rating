import { notFound } from "next/navigation";
import FollowOffers from "@/components/FollowOffers";
import LinkSource from "@/components/LinkSource";
import { HoursList, OpenNow } from "@/components/ShopHours";
import SocialFollow from "@/components/SocialFollow";
import { BRAND } from "@/lib/brand";
import { INLINE_ICON } from "@/lib/inlineIcon";
import { isIndianMobile, telHref } from "@/lib/phone";
import { getAddonFlags } from "@/lib/shopAddons";
import { getPublicShop } from "@/lib/shopCache";
import { getShopPageData, SHOP_PAGE_SECONDS } from "@/lib/shopPage";
import { accentOf } from "@/lib/shopPageCore";

// A shop's mini website, made to be put in an Instagram / Facebook bio. Only for
// shops with the Shop page add-on. No stars, no review request, no Google button.
export const revalidate = 300; // = SHOP_PAGE_SECONDS (must be a literal)
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const shop = await getPublicShop(slug);
  const flags = shop ? await getAddonFlags(slug) : null;
  const data = flags?.shopPage ? await getShopPageData(slug, shop.id) : null;
  const logo = typeof shop?.logoUrl === "string" && /^https:\/\//.test(shop.logoUrl) ? shop.logoUrl : null;
  return {
    title: shop ? shop.name : "Not found",
    robots: { index: false, follow: false },
    icons: { icon: INLINE_ICON },
    ...(data?.page?.published
      ? { openGraph: { type: "website", siteName: shop.name, title: shop.name, description: data.page.tagline || `Menu, timings and offers from ${shop.name}`, ...(logo ? { images: [{ url: logo }] } : {}) } }
      : {}),
  };
}

const endFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function Action({ href, icon, label, accent, primary, external }) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3.5 text-center text-sm font-semibold shadow-sm ring-1 ring-black/5 active:scale-[0.98]"
      style={primary ? { background: accent.main, color: "#fff" } : { background: "#fff", color: accent.deep }}
    >
      <span className="text-xl leading-none" aria-hidden="true">
        {icon}
      </span>
      {label}
    </a>
  );
}

export default async function ShopPageView({ params }) {
  const { slug } = await params;
  const shop = await getPublicShop(slug);
  if (!shop) notFound();
  const flags = await getAddonFlags(slug);
  const data = flags.shopPage ? await getShopPageData(slug, shop.id) : null;
  const page = data?.page;

  if (!page?.published) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-5 text-center">
        <h1 className="text-xl font-semibold">{shop.name}</h1>
        <p className="mt-2 text-muted">This page isn’t available right now. Thank you for visiting!</p>
      </main>
    );
  }

  const accent = accentOf(page.accent);
  const phone = shop.publicPhone;
  const wa = page.showWhatsApp && phone && isIndianMobile(phone) ? `https://wa.me/91${phone.replace(/\D/g, "").slice(-10)}` : null;
  const hasHours = page.hours.some((h) => !h.closed);
  const hasMenu = page.menuPublished && page.sections.some((s) => s.items.length);
  const actions = [
    hasMenu && { href: `/r/${shop.slug}/menu`, icon: "🍽️", label: "Menu", primary: true },
    phone && { href: telHref(phone), icon: "📞", label: "Call" },
    shop.mapsUrl && { href: shop.mapsUrl, icon: "📍", label: "Directions", external: true },
    wa && { href: wa, icon: "💬", label: "WhatsApp", external: true },
  ].filter(Boolean);
  const initials = shop.name.split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0]?.toUpperCase()).join("");
  const section = "mt-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200";

  return (
    <main className="mx-auto min-h-dvh max-w-md pb-8" style={{ background: accent.soft }}>
      <LinkSource slug={shop.slug} />
      <div className="px-5 pt-12 pb-16 text-center text-white" style={{ background: `linear-gradient(160deg, ${accent.deep}, ${accent.main})` }}>
        <h1 className="text-2xl font-bold tracking-tight">{shop.name}</h1>
        {page.tagline && <p className="mt-1.5 text-white/85">{page.tagline}</p>}
      </div>

      <div className="-mt-10 px-5">
        <div className="flex justify-center">
          {shop.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shop.logoUrl} alt={`${shop.name} logo`} width={80} height={80} className="size-20 rounded-3xl bg-white object-cover shadow-md ring-4 ring-white" />
          ) : (
            <div className="flex size-20 items-center justify-center rounded-3xl bg-white text-2xl font-bold shadow-md ring-4 ring-white" style={{ color: accent.main }}>
              {initials}
            </div>
          )}
        </div>
        {hasHours && (
          <div className="mt-3 flex justify-center">
            <OpenNow hours={page.hours} />
          </div>
        )}

        {actions.length > 0 && (
          <div className={`mt-5 grid gap-2.5 ${actions.length === 1 ? "grid-cols-1" : actions.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
            {actions.map((a) => (
              <Action key={a.label} {...a} accent={accent} />
            ))}
          </div>
        )}

        {data.offers.length > 0 && shop.offers && (
          <section className={section} aria-label="Current offers">
            <h2 className="font-bold" style={{ color: accent.deep }}>
              🎁 Offers right now
            </h2>
            <ul className="mt-3 space-y-3">
              {data.offers.map((o) => (
                <li key={o.id} className="rounded-2xl p-3.5 text-sm" style={{ background: accent.soft }}>
                  <p className="font-medium whitespace-pre-line">{o.text}</p>
                  <p className="mt-1.5 text-xs text-stone-600">
                    {o.endsAt ? `Till ${endFmt.format(new Date(o.endsAt))}` : "For a limited time"}
                    {o.code ? ` · Show code ${o.code} at the counter` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {page.about && (
          <section className={section}>
            <h2 className="font-bold" style={{ color: accent.deep }}>
              About us
            </h2>
            <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-stone-700">{page.about}</p>
          </section>
        )}

        {(hasHours || page.address) && (
          <section className={section}>
            {page.address && (
              <>
                <h2 className="font-bold" style={{ color: accent.deep }}>
                  Find us
                </h2>
                <p className="mt-2 text-sm text-stone-700">{page.address}</p>
              </>
            )}
            {hasHours && (
              <>
                <h2 className={`font-bold ${page.address ? "mt-5" : ""}`} style={{ color: accent.deep }}>
                  Opening hours
                </h2>
                <div className="mt-1">
                  <HoursList hours={page.hours} />
                </div>
              </>
            )}
          </section>
        )}

        {shop.offers && <FollowOffers slug={shop.slug} shopName={shop.name} whatsappAlways />}
        <SocialFollow instagramUrl={shop.instagramUrl} facebookUrl={shop.facebookUrl} />

        <p className="pt-8 text-center text-xs text-stone-500">
          Powered by {BRAND.name} ·{" "}
          <a href="/privacy" className="underline">
            Privacy
          </a>
        </p>
      </div>
    </main>
  );
}

if (revalidate !== SHOP_PAGE_SECONDS) throw new Error("revalidate must equal SHOP_PAGE_SECONDS");
