import { unstable_cache } from "next/cache";
import { ImageResponse } from "next/og";
import { connectDB } from "@/lib/db";
import { isShopOfferImage } from "@/lib/imageStore";
import { memLimit } from "@/lib/memLimit";
import { getClientIp, hashIp, ipGroup } from "@/lib/rateLimit";
import { BANNER_H, BANNER_ID_RE, BANNER_W, bannerFacts, rs } from "@/lib/pushBannerCore";
import Deal from "@/models/Deal";
import Shop from "@/models/Shop";

export const dynamic = "force-dynamic";

const HALF = BANNER_W / 2;

/** The product photo as a square JPEG (the picture drawer can't read WebP). null when it can't be had (then the plain photo is used instead). */
async function photoOf(url, shopId) {
  if (!url || !isShopOfferImage(url, shopId, "deals")) return null; // only a photo from the shop's own folder in our storage
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok || !/^image\//.test(res.headers.get("content-type") || "")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > 4 * 1024 * 1024) return null;
    const { default: sharp } = await import("sharp");
    const jpg = await sharp(buf, { limitInputPixels: 40_000_000 }).rotate().resize(HALF, BANNER_H, { fit: "cover" }).jpeg({ quality: 84 }).toBuffer();
    return `data:image/jpeg;base64,${jpg.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Draw the picture: the photo on the left, the discount, price and product on the right. 1024 × 512. Returns the bytes, or null when the deal is gone. */
async function draw(id) {
  await connectDB();
  const deal = await Deal.findById(id).select("name imageUrl shopId oldPrice newPrice percent hidden").lean();
  if (!deal || deal.hidden) return null;
  const shop = await Shop.findById(deal.shopId).select("name").lean();
  const f = bannerFacts({ ...deal, id }, shop?.name || "");
  const photo = await photoOf(deal.imageUrl, deal.shopId);
  if (deal.imageUrl && !photo) return { fallback: deal.imageUrl }; // the photo can't be made into a picture here: send the plain photo, as before

  // The badge must fit the panel: its figure is smaller for a three-digit discount, and "OFF" is sized to it.
  const big = f.percent ? (String(f.percent).length >= 3 ? 96 : 122) : 0;
  const panelW = photo ? HALF : BANNER_W;
  const image = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#064e3b" }}>
        {photo ? <img src={photo} width={HALF} height={BANNER_H} style={{ width: HALF, height: BANNER_H }} /> : null}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: panelW, height: "100%", padding: photo ? "30px 30px" : "30px 70px", alignItems: photo ? "flex-start" : "center", textAlign: photo ? "left" : "center", background: "linear-gradient(135deg, #059669, #064e3b)", color: "#ffffff" }}>
          {f.shop ? <div style={{ display: "flex", fontSize: 30, fontWeight: 700, opacity: 0.92, marginBottom: 14 }}>{f.shop}</div> : null}
          {f.percent ? (
            <div style={{ display: "flex", alignItems: "flex-end", background: "#facc15", color: "#1c1917", borderRadius: 22, padding: "2px 22px 6px", marginBottom: 16 }}>
              <div style={{ display: "flex", fontSize: big, fontWeight: 800, lineHeight: 1.1 }}>{`${f.percent}%`}</div>
              <div style={{ display: "flex", fontSize: Math.round(big * 0.4), fontWeight: 800, marginLeft: 12, marginBottom: Math.round(big * 0.12) }}>OFF</div>
            </div>
          ) : null}
          {f.price != null ? (
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: photo ? "flex-start" : "center" }}>
              <div style={{ display: "flex", fontSize: f.percent ? 84 : photo ? 100 : 130, fontWeight: 800, lineHeight: 1.1 }}>{rs(f.price)}</div>
              {f.was != null ? <div style={{ display: "flex", fontSize: 40, marginLeft: 20, marginBottom: 10, opacity: 0.8, textDecoration: "line-through" }}>{rs(f.was)}</div> : null}
            </div>
          ) : null}
          {f.name ? <div style={{ display: "flex", fontSize: f.price == null && !f.percent ? 72 : 38, fontWeight: 700, marginTop: 12, lineHeight: 1.2, justifyContent: photo ? "flex-start" : "center" }}>{f.name}</div> : null}
        </div>
      </div>
    ),
    { width: BANNER_W, height: BANNER_H }
  );
  const png = Buffer.from(await image.arrayBuffer());
  try {
    const { default: sharp } = await import("sharp");
    return { type: "image/jpeg", body: await sharp(png).jpeg({ quality: 86 }).toBuffer() }; // a notification picture should be light (about 80 KB)
  } catch {
    return { type: "image/png", body: png };
  }
}

const drawCached = (id, v) => unstable_cache(async () => {
  const r = await draw(id);
  if (!r) return null;
  return r.fallback ? { fallback: r.fallback } : { type: r.type, b64: r.body.toString("base64") };
}, ["nb-push-img-v1", id, v], { revalidate: 86400 })();

/**
 * The big picture of a deal notification. ?v= changes when the product's discount, price or photo changes (so each version is cached on
 * its own). Public data only: the product's name, price and photo, and the shop's name.
 */
export async function GET(req, { params }) {
  const { id } = await params;
  if (!BANNER_ID_RE.test(String(id))) return new Response("Not found", { status: 404 });
  const rl = memLimit(`pushimg:${hashIp(ipGroup(getClientIp(req)))}`, { limit: 600, windowMs: 60_000 });
  if (!rl.ok) return new Response("Too many requests", { status: 429, headers: { "Retry-After": String(rl.retryAfter || 60) } });
  const v = (new URL(req.url).searchParams.get("v") || "0").replace(/[^a-z0-9]/gi, "").slice(0, 16) || "0";
  const r = await drawCached(id, v).catch(() => null);
  if (!r) return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
  if (r.fallback) return Response.redirect(r.fallback, 302);
  const body = Buffer.from(r.b64, "base64");
  return new Response(body, { headers: { "Content-Type": r.type, "Content-Length": String(body.length), "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400" } });
}
