import { getAds, getFeatured } from "@/lib/ads";
import { getNearbyArea, getNearbyGlobal } from "@/lib/deals";
import { searchAnswer } from "@/lib/nearbySearch";
import { AREA_SIZES, cellOf, featuredEverywhere, featuredForCell, parseCell, SEARCH_SIZE, searchable } from "@/lib/dealsArea";
import { DEAL_CATEGORY_IDS } from "@/lib/dealsCore";
import { getEconomy } from "@/lib/economy";
import { bodyMemoMs, listCacheSeconds, searchCacheSeconds } from "@/lib/economyCore";
import { memoBody } from "@/lib/bodyMemo";
import { bad } from "@/lib/http";
import { mayAsk, networkOf } from "@/lib/crowdLimit";
import { trimCards } from "@/lib/feedCore";
import { getOpts } from "@/lib/nearbyOpts";
import { optsAsked } from "@/lib/nearbyOptsCore";
import { tooMany } from "@/lib/rateLimit";

const BUILD = process.env.NEXT_PUBLIC_BUILD_ID || ""; // which version of the app answers: a phone still running an older one opens the new one (components/NearbyApp.jsx)

// The built answer is reused for 5 seconds on this server, and the network keeps it for everyone for 2 minutes (listCacheSeconds); in economy
// mode they are longer.
const jsonText = (text, headers) => new Response(text, { headers: { "Content-Type": "application/json", ...headers } });
const cacheFor = (eco) => {
  const c = listCacheSeconds(eco);
  return { "Cache-Control": `public, max-age=${c.max}, s-maxage=${c.shared}, stale-while-revalidate=${c.swr}` };
};

/**
 * Shops with discounted products. Three kinds of answer, all without the customer's exact position:
 *  - no parameters: the city-wide best list (one shared copy for everyone);
 *  - ?c=<square>[&n=150|400]: the shops around one ~5 km square, nearest first (one shared copy per square);
 *  - ?q=words and/or ?cat=<type> and/or ?u=500|1000 [&c=<square>]: a search over every shop (about 100 results, nearest first with a square);
 *    When the words find nothing and look like a typing mistake, `fixed` says what was searched for instead (lib/searchFix.js).
 *  Any of them may carry &o=<time>: the latest change of the admin's switches the phone knows of. It gives every change addresses of its own, so the
 *  network can't answer with the switches from before it (lib/nearbyOptsCore.js, optsParam).
 * (?lat=&lng= is still accepted and is turned into its square straight away, so an exact position is never used or kept.)
 */
export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") || "").slice(0, 60);
  const cat = sp.get("cat") || "";
  const under = [500, 1000].includes(Number(sp.get("u"))) ? Number(sp.get("u")) : null;
  const hasLat = sp.get("lat") != null && sp.get("lat") !== "";
  const hasLng = sp.get("lng") != null && sp.get("lng") !== "";

  let cell = null;
  if (sp.get("c")) {
    cell = parseCell(sp.get("c"));
    if (!cell) return bad("That area isn’t valid");
  } else if (hasLat || hasLng) {
    cell = cellOf(Number(sp.get("lat")), Number(sp.get("lng")));
    if (!hasLat || !hasLng || !cell) return bad("That position isn’t valid");
  }
  if (cat && !DEAL_CATEGORY_IDS.includes(cat)) return bad("Unknown product type");

  const [{ on: eco }, { feed, voice, suggest, openNow, at }] = await Promise.all([getEconomy(), getOpts({ atLeast: optsAsked(sp) })]); // voice, suggest, openNow: the microphone, the suggestions of the search box and the "Open now" button; the products feed: a shop with many products sends ten with the shared lists (lib/feedCore.js)
  const forList = (shops) => (feed ? trimCards(shops) : shops);
  const searching = (q && searchable(q)) || cat || under != null;
  // Guarded in memory (no database write per app open); a search asks the database, so it is guarded tighter, per phone: its own random id
  // comes in a header, never in the address (the network would then keep one copy of the answer per phone).
  const rl = mayAsk(searching ? "search" : cell ? "area" : "global", networkOf(req), req.headers.get("x-nb-id"));
  if (!rl.ok) return tooMany(rl.retryAfter);

  if (searching) {
    // (the banners are not drawn beside a search: it does not wait long for them)
    const ask = { q: searchable(q) ? q : "", category: cat, under, cell };
    const { text, count } = await searchAnswer(ask, async ({ shops, fixed }) => ({ shops, ads: await Promise.race([getAds(), new Promise((r) => setTimeout(r, 1000, []))]), mode: "search", eco, feed, ...(fixed ? { fixed } : {}) }), `${eco ? "e" : ""}${feed ? "f" : ""}`);
    // A full list is what many people look for ("milk", "tomato") and the most work to make: the network keeps it for everyone for a minute (it holds
    // nothing of the customer's: the words, and at most a 5 km square, are in the address). A shorter one is made afresh for each phone: an owner
    // who looks for the product just added, changed or taken away must find it right the next moment (while very many people search, the server
    // itself answers from its memory and that takes up to about a minute: lib/nearbySearch.js).
    const c = searchCacheSeconds(eco);
    const many = count >= SEARCH_SIZE;
    return jsonText(text, { "Cache-Control": many ? `public, max-age=${c.max}, s-maxage=${c.shared}, stale-while-revalidate=${c.swr}` : `private, max-age=${c.max}` });
  }
  if (q) return Response.json({ shops: [], ads: await getAds(), mode: "search", eco, feed }); // one letter is too short to search
  if (cell) {
    const n = Number(sp.get("n"));
    const size = AREA_SIZES.includes(n) ? n : AREA_SIZES[0];
    const text = await memoBody(`a:${cell.cx}_${cell.cy}:${size}:${eco ? "e" : ""}${at}`, bodyMemoMs(eco), async () => {
      const [shops, ads, featured] = await Promise.all([getNearbyArea({ ...cell, n: size }), getAds(), getFeatured()]);
      return { shops: forList(shops), ads, featured: featuredForCell(featured, cell), mode: "area", eco, feed, voice, suggest, openNow, at, v: BUILD }; // only the featured shops this square could be shown
    });
    return jsonText(text, cacheFor(eco));
  }
  const text = await memoBody(`g:${eco ? "e" : ""}${at}`, bodyMemoMs(eco), async () => {
    const [shops, ads, featured] = await Promise.all([getNearbyGlobal(), getAds(), getFeatured()]);
    return { shops: forList(shops), ads, featured: featuredEverywhere(featured), mode: "global", eco, feed, voice, suggest, openNow, at, v: BUILD }; // before a position is shared, only the whole-city ones can show
  });
  return jsonText(text, cacheFor(eco));
}
