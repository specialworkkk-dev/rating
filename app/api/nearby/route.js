import { getAdsCached, getFeaturedCached } from "@/lib/ads";
import { getAreaCached, getNearbyCached, getNearbySearch } from "@/lib/deals";
import { AREA_SIZES, cellOf, featuredEverywhere, featuredForCell, parseCell, searchable } from "@/lib/dealsArea";
import { DEAL_CATEGORY_IDS } from "@/lib/dealsCore";
import { getEconomy } from "@/lib/economy";
import { bodyMemoMs, listCacheSeconds } from "@/lib/economyCore";
import { memoBody } from "@/lib/bodyMemo";
import { bad } from "@/lib/http";
import { memLimit } from "@/lib/memLimit";
import { getClientIp, hashIp, ipGroup, MINUTE, tooMany } from "@/lib/rateLimit";

// The built answer is reused for 5 seconds on this server (the shared cache underneath is 30 seconds); in economy mode both are longer.
const jsonText = (text, headers) => new Response(text, { headers: { "Content-Type": "application/json", ...headers } });
const cacheFor = (eco) => {
  const c = listCacheSeconds(eco);
  return { "Cache-Control": `public, max-age=${c.max}, s-maxage=${c.shared}, stale-while-revalidate=${c.swr}` };
};

/**
 * Shops with discounted products. Three kinds of answer, all without the customer's exact position:
 *  - no parameters: the city-wide best list (one shared copy for everyone);
 *  - ?c=<square>[&n=150|400]: the shops around one ~5 km square, nearest first (one shared copy per square);
 *  - ?q=words and/or ?cat=<type> [&c=<square>]: a search over every shop (about 100 results, nearest first with a square).
 * (?lat=&lng= is still accepted and is turned into its square straight away, so an exact position is never used or kept.)
 */
export async function GET(req) {
  const ip = hashIp(ipGroup(getClientIp(req)));
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") || "").slice(0, 60);
  const cat = sp.get("cat") || "";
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

  const eco = (await getEconomy()).on;
  const searching = (q && searchable(q)) || cat;
  // Shared, cached answers are guarded in memory (no database write per app open); a search asks the database, so it is guarded tighter.
  const rl = memLimit(`nearby${searching ? "s" : cell ? "a" : ""}:${ip}`, { limit: searching ? 40 : cell ? 60 : 90, windowMs: MINUTE });
  if (!rl.ok) return tooMany(rl.retryAfter);

  if (searching) {
    const [shops, ads] = await Promise.all([getNearbySearch({ q: searchable(q) ? q : "", category: cat, cell }), getAdsCached()]);
    return Response.json({ shops, ads, mode: "search", eco }, { headers: { "Cache-Control": `private, max-age=${eco ? 60 : 15}` } });
  }
  if (q) return Response.json({ shops: [], ads: await getAdsCached(), mode: "search", eco }); // one letter is too short to search
  if (cell) {
    const n = Number(sp.get("n"));
    const size = AREA_SIZES.includes(n) ? n : AREA_SIZES[0];
    const text = await memoBody(`a:${cell.cx}_${cell.cy}:${size}:${eco ? "e" : ""}`, bodyMemoMs(eco), async () => {
      const [shops, ads, featured] = await Promise.all([getAreaCached(cell, size), getAdsCached(), getFeaturedCached()]);
      return { shops, ads, featured: featuredForCell(featured, cell), mode: "area", eco }; // only the featured shops this square could be shown
    });
    return jsonText(text, cacheFor(eco));
  }
  const text = await memoBody(`g:${eco ? "e" : ""}`, bodyMemoMs(eco), async () => {
    const [shops, ads, featured] = await Promise.all([getNearbyCached(), getAdsCached(), getFeaturedCached()]);
    return { shops, ads, featured: featuredEverywhere(featured), mode: "global", eco }; // before a position is shared, only the whole-city ones can show
  });
  return jsonText(text, cacheFor(eco));
}
