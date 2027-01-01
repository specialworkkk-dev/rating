import MarketingLinks from "@/components/MarketingLinks";
import OfferComposer from "@/components/OfferComposer";
import OfferHistoryItem from "@/components/OfferHistoryItem";
import WhatsAppOffersList from "@/components/WhatsAppOffersList";
import WheelPanel from "@/components/WheelPanel";
import Link from "next/link";
import Speak from "@/components/Speak";
import PageHead from "@/components/PageHead";
import { tr } from "@/lib/ownerLang";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { siteUrl } from "@/lib/site";
import WheelSpin from "@/models/WheelSpin";
import { card, ownerMain } from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { fmtNum } from "@/lib/format";
import { LEGAL } from "@/lib/legal";
import { linkTotals } from "@/lib/linkStats";
import { offersLimit, offersLive, offersUsedThisMonth, pushConfigured } from "@/lib/offers";
import { getOwnerContext } from "@/lib/ownerContext";
import { publicShop } from "@/lib/shop";
import { imageStore } from "@/lib/imageStore";
import { templateById } from "@/lib/offerTemplates";
import ShopPhoneCard from "@/components/ShopPhoneCard";
import { DEFAULT_OFFERS_PRICE, formatINR } from "@/lib/pricing";
import Follower from "@/models/Follower";
import Offer from "@/models/Offer";
import WhatsAppOptIn from "@/models/WhatsAppOptIn";

export const metadata = { title: `Offers · ${BRAND.name}` };

const sentFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const dayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const monthFmt = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

function Premium({ shop }) {
  const price = Number.isFinite(shop.offersPrice) ? shop.offersPrice : DEFAULT_OFFERS_PRICE;
  return (
    <section className={`${card} space-y-4 text-center`}>
      <p className="text-4xl" aria-hidden="true">
        🔔
      </p>
      <div>
        <p className="text-xs font-bold tracking-wide text-amber-700 uppercase">⭐ Premium</p>
        <h1 className="mt-1 text-xl font-bold">Send offers to your customers’ phones</h1>
      </div>
      <ul className="mx-auto max-w-sm space-y-2 text-left text-sm text-stone-700">
        <li>✓ Customers tap “Follow for offers” on your rating page</li>
        <li>✓ You write an offer, e.g. “🎉 10% off this weekend!”, and press Send</li>
        <li>✓ It appears on their phones within seconds, like an app notification</li>
        <li>✓ iPhone customers can get them on WhatsApp</li>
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

export default async function OffersPage({ searchParams }) {
  const { shop, paused } = await getOwnerContext();
  const { template, tab: tabParam } = await searchParams;
  const lang = await getOwnerLang();
  const t = tr(lang);
  if (!shop?.offersEnabled) {
    return (
      <main className={ownerMain}>
        <Premium shop={shop || {}} />
      </main>
    );
  }

  // Only what this tab shows is loaded (the page used to run every query for every tab).
  const tab = ["send", "sent", "people", ...(shop.wheelEnabled ? ["prizes"] : []), "links"].includes(tabParam) ? tabParam : "send";
  const [devices, waTotal, waPeople, used, offers, links] = await Promise.all([
    tab === "send" || tab === "people" ? Follower.aggregate([{ $match: { shopId: shop._id } }, { $group: { _id: "$device", n: { $sum: 1 } } }]) : [],
    tab === "people" ? WhatsAppOptIn.countDocuments({ shopId: shop._id }) : 0,
    tab === "people" ? WhatsAppOptIn.find({ shopId: shop._id }).sort({ createdAt: -1 }).limit(50).lean() : [],
    tab === "send" ? offersUsedThisMonth(shop._id) : 0,
    tab === "sent" || tab === "prizes" ? Offer.find({ shopId: shop._id }).sort({ sentAt: -1 }).limit(120).lean() : [],
    tab === "links" ? linkTotals(shop._id, 30).catch(() => []) : [],
  ]);
  // Spin & Win offers (premium): prizes left and how many were won and used.
  let wheels = [];
  if (shop.wheelEnabled) {
    const wheelOffers = offers.filter((o) => o.wheel?.prizes?.length).slice(0, 6);
    const counts = wheelOffers.length
      ? await WheelSpin.aggregate([
          { $match: { offerId: { $in: wheelOffers.map((o) => o._id) } } },
          { $group: { _id: "$offerId", won: { $sum: 1 }, used: { $sum: { $cond: [{ $ifNull: ["$redeemedAt", false] }, 1, 0] } } } },
        ])
      : [];
    const by = Object.fromEntries(counts.map((c) => [String(c._id), c]));
    // A spin is deleted a month after its prize ended; what was given out stays known from the prizes that are left.
    const given = (o) => o.wheel.prizes.reduce((n, p) => n + Math.max(0, (p.total || 0) - (p.stock || 0)), 0);
    wheels = wheelOffers.map((o) => ({
      id: String(o._id),
      text: o.text,
      enabled: Boolean(o.wheel.enabled),
      ended: Boolean(o.endsAt && o.endsAt < new Date()),
      sentLabel: sentFmt.format(o.sentAt),
      useDays: o.wheel.useDays || 7,
      codeMode: o.wheel.codeMode || "auto",
      ownCode: o.wheel.ownCode || "",
      prizes: o.wheel.prizes.map((p) => ({ label: p.label, stock: p.stock, total: p.total })),
      won: Math.max(by[String(o._id)]?.won || 0, given(o)),
      used: (by[String(o._id)]?.won || 0) < given(o) ? null : by[String(o._id)]?.used || 0, // null: no longer known
    }));
  }
  const followers = devices.reduce((a, d) => a + d.n, 0);
  const byDevice = Object.fromEntries(devices.map((d) => [d._id, d.n]));
  const limit = offersLimit(shop);
  const live = offersLive(shop) && pushConfigured();

  // History grouped by month, newest first.
  const groups = [];
  for (const o of offers) {
    const m = monthFmt.format(o.sentAt);
    if (groups.at(-1)?.month !== m) groups.push({ month: m, items: [] });
    groups.at(-1).items.push({
      id: String(o._id),
      text: o.text,
      sentLabel: sentFmt.format(o.sentAt),
      endsLabel: o.endsAt ? dayFmt.format(o.endsAt) : null,
      url: `/r/${shop.slug}/offer/${o._id}`,
      imageUrl: o.imageUrl || null,
      code: o.code || null,
      redeemed: o.redeemed || 0,
      followers: o.followers || 0,
      sentTo: o.sentTo || 0,
      removed: o.removed || 0,
    });
  }

  const TABS = [
    ["send", "🎁", t.oSend],
    ["sent", "📋", t.oSent],
    ["people", "👥", t.oPeople],
    ...(shop.wheelEnabled ? [["prizes", "🎡", t.oPrizes]] : []),
    ["links", "🔗", t.oLinks],
  ];

  return (
    <main className={ownerMain}>
      <PageHead icon="🎁" title={t.offers} action={<Speak text={TABS.map((x) => x[2]).join(". ")} lang={lang} label={t.listen} />} />

      <nav className="grid gap-2" style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }} aria-label={t.offers}>
        {TABS.map(([id, icon, label]) => (
          <Link key={id} href={`/app/dashboard/offers?tab=${id}`} scroll={false} aria-current={tab === id ? "page" : undefined} className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-3 text-center ring-1 ${tab === id ? "bg-ink text-white ring-ink" : "bg-white text-stone-700 ring-stone-200"}`}>
            <span className="text-2xl" aria-hidden="true">{icon}</span>
            <span className="text-[13px] leading-tight font-semibold">{label}</span>
          </Link>
        ))}
      </nav>

      {paused && (
        <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
          Your rating page is paused, so offers are paused too. Your followers are kept.
        </p>
      )}
      {!pushConfigured() && (
        <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">Offers are being set up. Sending will open soon.</p>
      )}

      {tab === "people" && (<>
      <section className={`${card} grid grid-cols-3 gap-3 text-center`}>
        <div>
          <p className="text-2xl font-bold tabular-nums">{fmtNum(followers)}</p>
          <p className="text-xs text-muted">People who get your offers</p>
        </div>
        <div>
          <p className="text-2xl font-bold tabular-nums">{fmtNum(byDevice.Android || 0)}</p>
          <p className="text-xs text-muted">Android</p>
        </div>
        <div>
          <p className="text-2xl font-bold tabular-nums">{fmtNum((byDevice.Computer || 0) + (byDevice.iPhone || 0) + (byDevice.Other || 0))}</p>
          <p className="text-xs text-muted">iPhone &amp; computer</p>
        </div>
        <p className="col-span-3 text-xs text-muted">
          Customers join from your poster QR. Plus {fmtNum(waTotal)} people on WhatsApp (below).
        </p>
      </section>
      </>)}

      {tab === "send" && (
      <OfferComposer
        shopSlug={shop.slug}
        shopName={shop.name}
        logoUrl={shop.logoUrl || null}
        mapsUrl={publicShop(shop).mapsUrl}
        phone={shop.publicPhone || null}
        instagramUrl={shop.instagramUrl || null}
        facebookUrl={shop.facebookUrl || null}
        followers={followers}
        used={used}
        limit={limit}
        disabled={!live}
        initialText={templateById(template)?.text || ""}
        canUploadPhoto={Boolean(imageStore())}
        wheelEnabled={Boolean(shop.wheelEnabled)}
        lang={lang}
      />
      )}

      {tab === "prizes" && shop.wheelEnabled && <WheelPanel wheels={wheels} shopName={shop.name} lang={lang} wheelUrl={`${await siteUrl()}/r/${shop.slug}/offers`} />}

      {tab === "links" && (<>
      <MarketingLinks slug={shop.slug} stats={links} cardOn={shop.linkCard?.on === true} />

      <ShopPhoneCard phone={shop.publicPhone || ""} />
      </>)}

      {tab === "sent" && (
      <section className={card}>
        <h2 className="font-semibold">Sent offers</h2>
        {groups.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No offers sent yet.</p>
        ) : (
          groups.map((g) => (
            <div key={g.month} className="mt-3">
              <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{g.month}</h3>
              <ul className="divide-y divide-stone-100">
                {g.items.map((o) => (
                  <OfferHistoryItem key={o.id} offer={o} />
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
      )}

      {tab === "people" && (
      <WhatsAppOffersList
        total={waTotal}
        people={waPeople.map((p) => ({ id: String(p._id), name: p.name || "", phone: p.phone }))}
      />
      )}

      <p className="text-xs text-muted">
        Never offer discounts or gifts in exchange for a rating or a Google review. Offers must be open to all your followers.
      </p>
    </main>
  );
}
