import DealsManager from "@/components/DealsManager";
import { NbLangProvider } from "@/components/NbLang";
import { card } from "@/components/ui";
import { daysAllowed, longestBooking } from "@/lib/boostCore";
import { connectDB } from "@/lib/db";
import { reactionRowsOfShop } from "@/lib/dealReactions";
import { tally } from "@/lib/dealReactionsCore";
import { ownerDeal } from "@/lib/deals";
import { shopMonthBill } from "@/lib/dealsBilling";
import { shopNumbers } from "@/lib/dealsNumbers";
import { dueState, rulesFor } from "@/lib/dealsBillingCore";
import { categoriesFor, DEAL_DEFAULT_DAYS, istToday } from "@/lib/dealsCore";
import { getDealsSettings } from "@/lib/dealsSettings";
import { getGuideFlags } from "@/lib/nearbyGuide";
import { getLook } from "@/lib/nearbyOpts";
import { lariOpts } from "@/lib/nearbyOptsCore";
import { getSupportPhone } from "@/lib/supportPhone";
import { imageStore } from "@/lib/imageStore";
import { photoSlotsOf, slotsView } from "@/lib/photoSlots";
import { tr } from "@/lib/ownerLang";
import Boost from "@/models/Boost";
import Deal from "@/models/Deal";

/** The products-on-discount screen, shared by the owner's page and a shop's password link. `slug` is set for the password link. */
export default async function DealsScreen({ shop, lang, slug = null }) {
  const t = tr(lang);
  if (!(shop.dealsLimit > 0)) {
    return (
      <section className={`${card} space-y-2 text-center`}>
        <p className="text-4xl" aria-hidden="true">🏷️</p>
        <h2 className="text-lg font-bold">{t.dlIntroTitle}</h2>
        <p className="text-sm text-stone-700">{t.dlIntro}</p>
        <p className="text-sm text-muted">{t.dlOffMsg}</p>
      </section>
    );
  }
  await connectDB();
  // Everything the screen needs is asked at the same time (one trip to the database, not three in a row).
  // A shop on a fixed monthly price shows no per-product bill, so that part is not even worked out.
  const flat = shop.dealsFee > 0;
  const [found, ended, settings, bill, reactRows, numbers, guide, opts, supportPhone, boosts] = await Promise.all([
    Deal.find({ shopId: shop._id, endsAt: { $gte: new Date() } }).sort({ createdAt: -1 }).limit(100).lean(),
    Deal.find({ shopId: shop._id, endsAt: { $lt: new Date() } }).sort({ endsAt: -1 }).limit(12).lean(), // recently ended: the owner can put one back
    getDealsSettings(),
    flat ? { products: 0, days: 0, paise: 0 } : shopMonthBill(shop._id),
    reactionRowsOfShop(shop._id),
    shopNumbers(shop._id).catch(() => null), // a counting hiccup must never stop the products page from opening
    getGuideFlags(), // the admin's walking-help switch: the "Help customers find you" part shows only when it is on
    getLook(), // the optional new parts (all off until the admin switches them on)
    slug ? getSupportPhone().catch(() => "") : "", // lari wala only: "Ask us to set it" for a phone that refuses its location
    Boost.find({ shopId: shop._id, status: "paid", endsOn: { $gte: istToday() } }).select("type startsOn endsOn").lean().catch(() => []), // paid boosts still to run: warn if the products end first
  ]);
  // The new lari-screen parts are for lari wala only (the password link), never for a shop owner's own page.
  const lari = slug ? lariOpts(opts, shop.newScreen) : null;
  const look = Boolean(slug && opts.lookLari); // the new look, also for lari wala only
  const slots = slotsView(await photoSlotsOf(shop, settings)); // product-photo slots (off unless the admin switched them on)
  const counts = tally([...found, ...ended].map((d) => String(d._id)), reactRows); // likes, shares and clicks, per product
  const mine = (d) => (lari?.sold ? ownerDeal(d) : { ...ownerDeal(d), soldOn: undefined }); // "Sold out today" only while the admin has it on
  const deals = found.map((d) => ({ ...mine(d), stats: counts[String(d._id)] }));
  const endedDeals = ended.map((d) => ({ ...ownerDeal(d), stats: counts[String(d._id)] }));
  const rules = rulesFor(shop, settings); // how long a product may stay, and the price per product per day
  const loc = shop.dealsLocation;
  const now = new Date();
  const dayFromToday = (n) => istToday(new Date(now.getTime() + (n - 1) * 86400e3));
  // During a paid boost a new product starts with the boost's last day, so an old one can be swapped out.
  const holdTill = boosts.reduce((m, b) => (b.endsOn > (m || "") ? b.endsOn : m), null);
  const maxDays = daysAllowed(rules.maxDays, holdTill, istToday(now));
  const usualEnd = dayFromToday(Math.min(DEAL_DEFAULT_DAYS, rules.maxDays));
  // One fixed monthly price the admin decided (lari wala): the owner sees just this and its due date, no per-product price.
  const fee = shop.dealsFee > 0 ? { amount: shop.dealsFee, due: shop.dealsDue || null, ...(dueState(shop.dealsDue, istToday(now)) || {}) } : null;
  const words = Object.fromEntries(Object.entries(t).filter(([k]) => k.startsWith("dl") || k.startsWith("bstCov") || k === "cancel"));
  return (
    // The product cards borrow the customer app's ribbon ("30% OFF"), which takes its words from here.
    <NbLangProvider lang={lang}>
    <DealsManager
      // The app can show a saved copy of this page first and then bring fresh data; a new key makes the screen start from the fresh data.
      look={look}
      key={`${look}|${istToday(now)}|${JSON.stringify(lari)}|${opts.newChips}|${shop.dealsCat || ""}|${slots.on}|${slots.limit}|${slots.photos.length}|${shop.dealsLimit}|${maxDays}|${holdTill}|${rules.price}|${bill.paise}|${fee?.amount}|${fee?.due}|${loc?.lat},${loc?.lng},${loc?.area},${loc?.address},${lari?.here && loc?.hereAt ? `${new Date(loc.hereAt).getTime()}${loc.areaCheck ? "?" : ""}` : ""}|${shop.dealsPhoto || ""}|${shop.dealsLandmark || ""}|${shop.dealsEntrance || ""}|${guide.walk ? 1 : 0}|${shop.publicPhone || ""}|${shop.dealsHours?.open || ""}${shop.dealsHours?.close || ""}${shop.dealsHours?.closedDay ?? ""}|${numbers ? `${numbers.today.open}.${numbers.today.directions}.${numbers.today.call}.${numbers.week.open}` : ""}|${deals.map((d) => `${d.id}${d.hidden}${d.oldPrice}.${d.newPrice}.${d.percent}.${d.category}.${d.endsAt}.${d.soldOn || ""}.${d.stats.likes}.${d.stats.shares}.${d.stats.clicks}`).join()}|${endedDeals.map((d) => d.id).join()}`}
      slots={slots}
      slug={slug}
      boost={longestBooking(boosts.map((b) => ({ type: b.type, startsOn: b.startsOn, endsOn: b.endsOn })))}
      holdTill={holdTill}
      lari={lari}
      categories={categoriesFor(opts.newChips)}
      newChips={opts.newChips}
      defaultCategory={slug && shop.dealsCat && categoriesFor(opts.newChips).some((c) => c.id === shop.dealsCat) ? shop.dealsCat : ""}
      supportPhone={supportPhone || ""}
      shopName={shop.name}
      lang={lang}
      limit={shop.dealsLimit}
      initialDeals={deals}
      initialEnded={endedDeals}
      initialLocation={Number.isFinite(loc?.lat) ? { lat: loc.lat, lng: loc.lng, area: loc.area || "", address: loc.address || "", ...(loc.hereAt ? { hereAt: new Date(loc.hereAt).toISOString() } : {}), ...(loc.areaCheck ? { areaCheck: true } : {}) } : null}
      initialShopPhoto={shop.dealsPhoto || null}
      guideOn={guide.walk}
      initialLandmark={shop.dealsLandmark || ""}
      initialEntrance={shop.dealsEntrance || null}
      initialPhone={slug ? shop.publicPhone || "" : null}
      numbers={numbers}
      initialHours={shop.dealsHours?.open ? { open: shop.dealsHours.open, close: shop.dealsHours.close, closedDay: Number.isInteger(shop.dealsHours.closedDay) ? shop.dealsHours.closedDay : "" } : { open: "", close: "", closedDay: "" }}
      canUploadPhoto={Boolean(imageStore())}
      defaultEnds={holdTill && holdTill > usualEnd ? holdTill : usualEnd}
      minEnds={istToday(now)}
      maxEnds={dayFromToday(maxDays)}
      maxDays={maxDays}
      price={rules.price}
      bill={fee ? { products: 0, days: 0, paise: 0 } : { products: bill.products, days: bill.days, paise: bill.paise }}
      fee={fee}
      w={words}
    />
    </NbLangProvider>
  );
}
