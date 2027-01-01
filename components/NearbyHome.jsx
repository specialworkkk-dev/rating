import { unstable_cache } from "next/cache";
import NearbyApp from "@/components/NearbyApp";
import { getAdsFresh, getFeaturedFresh } from "@/lib/ads";
import { featuredEverywhere } from "@/lib/dealsArea";
import NearbyShell from "@/components/NearbyShell";
import { getNearbyGlobal, NEARBY_TAG, plain } from "@/lib/deals";
import { getOpts } from "@/lib/nearbyOpts";
import { optsParam } from "@/lib/nearbyOptsCore";
import { getEconomy } from "@/lib/economy";
import { trimCards } from "@/lib/feedCore";

// Starts that request while the app's code is still downloading, only needed when the page has no list inside it.
const early = (at) => `window.__nbEarly=fetch("/api/nearby${optsParam(at)}").then(function(r){return r.ok?r.json():null}).catch(function(){return null})`;

const LIGHT_FIRST = 36; // shops carried by the "lighter first page"

// Next.js gives a page the shortest life, and all the tags, of the saved copies used to build it. The list itself is read from the database, so
// these two small ones decide: with shops in it the page lives its half hour, and the admin's changes drop it by its tag (clearNearbyCache).

// A page with no shops in it must not stay for half an hour: this one lives 30 seconds.
const keepShort = unstable_cache(async () => true, ["nearby-page-short"], { revalidate: 30, tags: [NEARBY_TAG] });

// Remembers that a language's page has been built with shops in it. Without `now` it only asks (an error when it has not been).
const builtOnce = (lang, now = false) =>
  unstable_cache(
    async () => {
      if (!now) throw new Error("not built yet");
      return true;
    },
    ["nearby-page-built", lang],
    { tags: [NEARBY_TAG] }
  )();

async function readAll(lang) {
  try {
    const [all, ads, featured] = await Promise.all([getNearbyGlobal(), getAdsFresh(), getFeaturedFresh()]);
    return [plain(all), ads, featuredEverywhere(featured)]; // the page is the same for everyone, so only the whole-city ones (the app asks again once it knows where the customer is)
  } catch (err) {
    // The database doesn't answer. An error keeps the last good page up, and this is tried again soon. Only when there is no such page
    // (the admin's change has just dropped it) does the app open without its list.
    if (await builtOnce(lang).catch(() => false)) throw err;
    console.error("[nearby] the home page is built without its list:", err?.message);
    return [null, [], []];
  }
}

/**
 * The home page in one language. It is built with the shop list already inside it, so a customer sees shops the moment the page arrives,
 * and is kept for half an hour (PAGE_SECONDS in lib/economyCore.js) or until the admin changes something. A phone that gets a copy older
 * than 2 minutes asks /api/nearby for the fresh list by itself. If the list can't be read, the page
 * opens empty, the app asks /api/nearby, and the page is built again half a minute later.
 * It is never made while the site is being built (app/nearby/l/[lang]/page.jsx): the switches decide how it looks.
 */
export default async function NearbyHome({ lang }) {
  // The admin's switches come first, and are read fresh: the list is made by them, and an old one would stay in the page for half an hour.
  const [eco, opts] = await Promise.all([getEconomy({ fresh: true }), getOpts({ fresh: true })]);
  // The database doesn't answer and this server has never read the switches: the last good page stays up, rather than one in the wrong look.
  if (opts.blind && (await builtOnce(lang).catch(() => false))) throw new Error("the switches could not be read");
  const [found, ads, featured] = await readAll(lang);
  const all = found && opts.feed ? trimCards(found) : found; // the products feed sends ten products of a shop, not all of them
  await (all?.length ? builtOnce(lang, true) : keepShort());
  if (opts.unsure) await keepShort(); // the switches could not be read: the page is made again soon, with the right ones
  // "Lighter first page" (off unless the admin switched it on): the page carries only the first shops, and the app asks for the rest
  // the moment it is idle. The shops come already in the order the app shows them, so the first screen is the same.
  const partial = Boolean(opts.lightPage && all && all.length > LIGHT_FIRST);
  const shops = partial ? all.slice(0, LIGHT_FIRST) : all;
  return (
    <NearbyShell lang={lang} look={Boolean(opts.lookCustomer)} lookAt={opts.lookAt} optsAt={opts.at}>
      {shops ? null : <script dangerouslySetInnerHTML={{ __html: early(opts.at) }} />}
      <NearbyApp initialShops={shops} initialAds={ads} initialFeatured={featured} initialEco={Boolean(eco.on)} initialFeed={Boolean(opts.feed)} initialVoice={Boolean(opts.voice)} initialSuggest={Boolean(opts.suggest)} initialOpenNow={Boolean(opts.openNow)} optsSince={opts.at} generatedAt={shops ? Date.now() : 0} partial={partial} />
    </NearbyShell>
  );
}
