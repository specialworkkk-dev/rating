import NearbyApp from "@/components/NearbyApp";
import { getAdsCached, getFeaturedCached } from "@/lib/ads";
import { featuredEverywhere } from "@/lib/dealsArea";
import NearbyShell from "@/components/NearbyShell";
import { getNearbyCached } from "@/lib/deals";
import { getEconomy } from "@/lib/economy";

// Starts that request while the app's code is still downloading, only needed when the page has no list inside it.
const EARLY = `window.__nbEarly=fetch("/api/nearby").then(function(r){return r.ok?r.json():null}).catch(function(){return null})`;

async function firstList() {
  if (process.env.NEXT_PHASE === "phase-production-build") return null; // never wait for the database while building
  try {
    return await getNearbyCached();
  } catch {
    return null;
  }
}

async function firstAds() {
  if (process.env.NEXT_PHASE === "phase-production-build") return [];
  return getAdsCached(); // never throws; no banner is better than no app
}

async function firstFeatured() {
  if (process.env.NEXT_PHASE === "phase-production-build") return [];
  return featuredEverywhere(await getFeaturedCached()); // never throws; the page is the same for everyone, so only the whole-city ones (the app asks again once it knows where the customer is)
}

/**
 * The home page in one language. It is built with the shop list already inside it and rebuilt at most every 30 seconds
 * (the same freshness as /api/nearby), so a customer sees shops the moment the page arrives. If the list can't be read
 * (or while the site is being built), the page opens empty and the app asks /api/nearby.
 */
export default async function NearbyHome({ lang }) {
  const [shops, ads, featured, eco] = await Promise.all([firstList(), firstAds(), firstFeatured(), process.env.NEXT_PHASE === "phase-production-build" ? { on: false } : getEconomy()]);
  return (
    <NearbyShell lang={lang}>
      {shops ? null : <script dangerouslySetInnerHTML={{ __html: EARLY }} />}
      <NearbyApp initialShops={shops} initialAds={ads} initialFeatured={featured} initialEco={Boolean(eco.on)} generatedAt={shops ? Date.now() : 0} />
    </NearbyShell>
  );
}
