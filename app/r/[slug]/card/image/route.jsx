import { unstable_cache } from "next/cache";
import { ImageResponse } from "next/og";
import { getLinkCard } from "@/lib/linkCard";
import { defaultLine, drawable, LINK_CARD_STYLES, linkCardVersion } from "@/lib/linkCardCore";
import { shopTag } from "@/lib/shopCache";

// The picture a pasted link card shows (1200×630). Drawn with the built-in font, so a name or line in
// another script is left off the picture (the link's title and description still carry it).
const picture = (c) =>
  unstable_cache(
    async () => {
      const s = LINK_CARD_STYLES[c.style];
      const name = drawable(c.name) ? c.name : null;
      const line = c.line && drawable(c.line) ? c.line : defaultLine(c.target);
      const K = 1000 / 1200; // a smaller picture (1000×525) is lighter and just as sharp in a chat preview
      const size = Math.round((!name ? 80 : name.length > 28 ? 64 : name.length > 16 ? 84 : 104) * K);
      const image = new ImageResponse(
        (
          <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: `linear-gradient(135deg, ${s.from}, ${s.to})`, color: s.text, padding: 60, textAlign: "center" }}>
            <div style={{ display: "flex", fontSize: size, fontWeight: 800, lineHeight: 1.1, maxWidth: 840, justifyContent: "center" }}>{name || "Visit our page"}</div>
            {line ? <div style={{ display: "flex", marginTop: 24, fontSize: 37, opacity: 0.92, maxWidth: 840, justifyContent: "center" }}>{line}</div> : null}
            <div style={{ display: "flex", marginTop: 46, fontSize: 33, fontWeight: 700, background: s.chip, color: s.chipText, padding: "13px 37px", borderRadius: 999 }}>Tap to open →</div>
          </div>
        ),
        { width: 1000, height: 525 }
      );
      return Buffer.from(await image.arrayBuffer()).toString("base64");
    },
    ["link-card-picture-v2", c.slug, linkCardVersion(c)],
    { tags: [shopTag(c.slug)], revalidate: 86400 }
  )().then((b64) => Buffer.from(b64, "base64"));

export async function GET(req, { params }) {
  const { slug } = await params;
  const c = await getLinkCard(slug);
  if (!c) return new Response("Not found", { status: 404 });
  const body = await picture(c);
  return new Response(body, {
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(body.length),
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      // ?download=1 saves the picture (to post it as an image on Instagram, Facebook, WhatsApp status…)
      ...(new URL(req.url).searchParams.get("download") === "1" ? { "Content-Disposition": `attachment; filename="card-${c.slug}.png"` } : {}),
    },
  });
}
