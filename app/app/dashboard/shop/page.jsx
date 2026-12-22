import QRCode from "qrcode";
import ShopPageEditor from "@/components/ShopPageEditor";
import { card, ownerMain } from "@/components/ui";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { tr } from "@/lib/ownerLang";
import { SHOP_PAGE_DEFAULT_PRICE } from "@/lib/addons";
import { BRAND } from "@/lib/brand";
import { connectDB } from "@/lib/db";
import { LEGAL } from "@/lib/legal";
import { getOwnerContext } from "@/lib/ownerContext";
import { formatINR } from "@/lib/pricing";
import { siteUrl } from "@/lib/site";
import { plainShopPage } from "@/lib/shopPage";
import ShopPage from "@/models/ShopPage";

export const metadata = { title: `Shop · ${BRAND.name}` };

function Teaser({ shop }) {
  const price = Number.isFinite(shop?.shopPagePrice) ? shop.shopPagePrice : SHOP_PAGE_DEFAULT_PRICE;
  return (
    <section className={`${card} space-y-4 text-center`}>
      <p className="text-4xl" aria-hidden="true">
        🏪
      </p>
      <div>
        <p className="text-xs font-bold tracking-wide text-amber-700 uppercase">⭐ Premium</p>
        <h1 className="mt-1 text-xl font-bold">Your own menu and shop page</h1>
      </div>
      <ul className="mx-auto max-w-sm space-y-2 text-left text-sm text-stone-700">
        <li>✓ A beautiful digital menu customers open by scanning a QR on the table</li>
        <li>✓ Change a price or mark “sold out today” in seconds, no reprinting</li>
        <li>✓ A shop page to put in your Instagram bio: hours, “Open now”, call, directions, WhatsApp and your latest offers</li>
        <li>✓ Printable table card with your QR</li>
      </ul>
      <p className="text-sm">
        <b>{formatINR(price)}/month</b> on top of your plan.
      </p>
      <p className="text-sm text-muted">
        To switch it on, contact us{LEGAL.contactEmail ? " at " : ""}
        {LEGAL.contactEmail && (
          <a href={`mailto:${LEGAL.contactEmail}`} className="font-medium text-brand-700 underline">
            {LEGAL.contactEmail}
          </a>
        )}
        {LEGAL.contactEmail ? "" : " (your account manager)"}.
      </p>
    </section>
  );
}

export default async function ShopPageDashboard() {
  const { shop } = await getOwnerContext();
  if (!shop?.shopPageEnabled) {
    return (
      <main className={ownerMain}>
        <Teaser shop={shop || {}} />
      </main>
    );
  }
  await connectDB();
  const doc = await ShopPage.findOne({ shopId: shop._id }).lean();
  const initial = plainShopPage(doc);
  const base = await siteUrl();
  const shopUrl = `${base}/r/${shop.slug}/shop`;
  const menuUrl = `${base}/r/${shop.slug}/menu`;
  const qr = (url, dark) => QRCode.toDataURL(url, { errorCorrectionLevel: "Q", margin: 1, width: 640, color: { dark, light: "#ffffff" } });
  const [menuQr, shopQr] = await Promise.all([qr(menuUrl, "#1c1917"), qr(shopUrl, "#1c1917")]);

  return (
    <main className={ownerMain}>
      <ShopPageEditor
        title={tr(await getOwnerLang()).shopShort}
        shopName={shop.name}
        initial={initial}
        urls={{ shop: shopUrl, menu: menuUrl, shopIg: `${shopUrl}?from=instagram`, shopFb: `${shopUrl}?from=facebook` }}
        qr={{ menu: menuQr, shop: shopQr }}
        hasPhone={Boolean(shop.publicPhone)}
      />
    </main>
  );
}
