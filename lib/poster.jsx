import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { unstable_cache } from "next/cache";
import { ImageResponse } from "next/og";
import { PDFDocument } from "pdf-lib";
import QRCode from "qrcode";
import sharp from "sharp";
import { artFor, indianDesignById, primsToSvg } from "@/lib/indianArt";
import { POSTER_DESIGN } from "@/lib/posterDesign";
import { getPosterBrand } from "@/lib/posterBrand";
import { splitBrandLine } from "@/lib/posterBrandCore";
import { shopTag } from "@/lib/shopCache";

// Every poster size is ISO A-series, so one layout (1 : √2) fits all of them.
export const POSTER_SIZES = {
  a4: { label: "A4 poster", pt: [595.28, 841.89] },
  a5: { label: "A5 standee", pt: [419.53, 595.28] },
  a6: { label: "A6 table card", pt: [297.64, 419.53] },
};

// ≈210 dpi at A4, ≈300 dpi at A5 / A6: sharp in print, and fast enough to
// render inside a serverless time limit. The QR itself is vector, so it is crisp.
const PRINT_WIDTH = 1754;
const PREVIEW_WIDTH = 620;

const COLORS = {
  cream: "#fff8eb",
  brand: "#f59e0b",
  brandDark: "#b45309",
  ink: "#1c1917",
  muted: "#78716c",
};

let fontsPromise;
function loadFonts() {
  fontsPromise ??= Promise.all([
    readFile(join(process.cwd(), "assets/fonts/Geist-Regular.ttf")),
    readFile(join(process.cwd(), "assets/fonts/Geist-Bold.ttf")),
  ]).then(([regular, bold]) => [
    { name: "Geist", data: regular, weight: 400, style: "normal" },
    { name: "Geist", data: bold, weight: 700, style: "normal" },
  ]);
  return fontsPromise;
}

/** The QR code alone as SVG markup (vector, so it stays sharp at any size). */
export function qrSvg(url) {
  return QRCode.toString(url, {
    type: "svg",
    errorCorrectionLevel: "Q", // survives scratches / glare on a printed standee
    margin: 0,
    color: { dark: COLORS.ink, light: "#ffffff" },
  });
}

/** The QR code alone as a PNG (for shops that design their own standee). */
export function qrPng(url) {
  return QRCode.toBuffer(url, {
    type: "png",
    errorCorrectionLevel: "Q",
    margin: 2,
    width: 1200,
    color: { dark: COLORS.ink, light: "#ffffff" },
  });
}

/**
 * Fetch the shop logo as a data URI so a slow or broken logo URL can't break
 * the poster. Cloudinary logos are converted to a square PNG on the fly.
 */
async function logoDataUri(logoUrl) {
  if (!logoUrl) return null;
  let url = logoUrl;
  if (url.includes("res.cloudinary.com") && url.includes("/upload/")) {
    url = url.replace("/upload/", "/upload/f_png,w_400,h_400,c_fill/");
  }
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const type = (res.headers.get("content-type") || "").split(";")[0];
    if (!res.ok || !["image/png", "image/jpeg", "image/svg+xml"].includes(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 3 * 1024 * 1024) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

function Star({ size, color = COLORS.brand }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path
        fill={color}
        d="M12 2.5l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.52l-5.88 3.09 1.12-6.55L2.48 9.42l6.58-.96L12 2.5z"
      />
    </svg>
  );
}

// The image renderer (Satori) puts uneven gaps after some words when it wraps
// on normal spaces. Non-breaking spaces render evenly, so text is joined with
// them and long shop names are wrapped into lines here instead.
const nb = (s) => s.replace(/ /g, "\u00a0");

function wrapWords(text, maxChars) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Font size and line breaks for the shop name, so it always fits the width. */
function nameLayout(name, u) {
  if (name.length <= 15) return { size: 8.5 * u, lines: [name] };
  if (name.length <= 40) return { size: 6.8 * u, lines: wrapWords(name, 20) };
  return { size: 5.2 * u, lines: wrapWords(name, 27) };
}

/**
 * A shop name in Hindi or Gujarati letters. The image renderer (Satori) puts such letters one after another and does not join them
 * ("કિ", "श्री" come out misspelt), so those lines are drawn by sharp, which writes them properly. One picture per line: [{ src, w, h }],
 * or null for a name in other letters (or when it can't be drawn): then the text is used as it is.
 */
async function nameArt({ lines, size }, color, maxWidth) {
  const all = lines.join(" ");
  const family = /\p{Script=Gujarati}/u.test(all) ? "Gujarati" : /\p{Script=Devanagari}/u.test(all) ? "Devanagari" : null;
  if (!family) return null;
  try {
    const safe = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const fontfile = (f) => join(process.cwd(), `assets/fonts/NotoSans${f}-Bold.ttf`);
    // A name with both scripts: a font file once read stays known, so the other one fills in the letters this one lacks.
    if (family === "Gujarati" && /\p{Script=Devanagari}/u.test(all)) await sharp({ text: { text: "अ", font: "Noto Sans Devanagari Bold 12", fontfile: fontfile("Devanagari") } }).png().toBuffer();
    const out = [];
    for (const text of lines) {
      const { data, info } = await sharp({ text: { text: `<span foreground="${color}">${safe(text)}</span>`, font: `Noto Sans ${family} Bold ${Math.round(size)}`, fontfile: fontfile(family), dpi: 72, rgba: true } })
        .png()
        .toBuffer({ resolveWithObject: true });
      const k = Math.min(1, maxWidth / info.width);
      out.push({ src: `data:image/png;base64,${data.toString("base64")}`, w: Math.round(info.width * k), h: Math.round(info.height * k) });
    }
    return out;
  } catch (err) {
    console.error("[poster] the name could not be drawn in its own script:", err?.message);
    return null;
  }
}

// An Indian design: the same poster (same words, same QR) with its own colours and artwork behind and over it.
// `art` is { bg, fg } as SVG data URIs sized to the poster; the footer band is 10u tall, so the art stops above it.
const BAND_U = 10;
function posterArt(design, width) {
  const a = artFor(design.id, 1000, 1414, { b: BAND_U * 10 });
  const uri = (prims) => `data:image/svg+xml;base64,${Buffer.from(primsToSvg(prims, 1000, 1414, width, Math.round(width * Math.SQRT2))).toString("base64")}`;
  return { bg: uri(a.bg), fg: a.fg.length ? uri(a.fg) : null };
}

const initialsOf = (name) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0]?.toUpperCase())
    .join("");

function Poster({ shop, url, qr, logo, width, design = null, art = null, brand = null, drawn = null, face = null }) {
  const u = width / 100; // 1u = 1% of the poster width
  const T = design
    ? { bg: `linear-gradient(160deg, ${design.pal.bg1}, ${design.pal.bg2})`, ink: design.pal.text, accent: design.pal.accent, accentText: design.pal.accentText, muted: design.pal.text, mutedOp: 0.72, chipBg: design.pal.accent, chipText: design.pal.accentText }
    : { bg: COLORS.cream, ink: COLORS.ink, accent: COLORS.brandDark, accentText: "#ffffff", muted: COLORS.muted, mutedOp: 1, chipBg: "#feeac7", chipText: COLORS.brandDark };
  const height0 = Math.round(width * Math.SQRT2);
  const layer = { position: "absolute", top: 0, left: 0, width, height: height0, display: "flex" };
  const height = Math.round(width * Math.SQRT2);
  const name = nameLayout(shop.name, u);
  // With the "Nearby Deals" badge above the QR there is a little less room, so the shop's picture and the code are a touch smaller (the code is still big enough to scan from a table).
  const shopLogo = brand ? 13 : 16;
  const qrSize = brand ? 37 : 44;
  const badgeLines = brand ? splitBrandLine(brand.text) : [];
  const badgeChars = Math.max(1, ...badgeLines.map((l) => Array.from(l).length));
  const badgeFont = Math.min(4, 27 / (badgeChars * 0.58)) * u;

  return (
    <div
      style={{
        width,
        height,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        background: T.bg,
        fontFamily: "Geist",
        color: T.ink,
        ...(design ? { position: "relative" } : {}),
      }}
    >
      {art?.bg && (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
        <img src={art.bg} width={width} height={height0} style={layer} />
      )}
      <div
        style={{
          flex: 1,
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-around",
          padding: `${(design ? (name.lines.length >= 3 ? 7 : name.lines.length === 2 ? 9.5 : 12) : 5) * u}px ${8 * u}px ${3 * u}px`,
        }}
      >
        {/* Shop identity */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
            <img
              src={logo}
              width={shopLogo * u}
              height={shopLogo * u}
              style={{ borderRadius: 3.5 * u, objectFit: "cover", border: `${0.4 * u}px solid ${design ? T.accent : "#e7e5e4"}` }}
            />
          ) : (
            <div
              style={{
                width: shopLogo * u,
                height: shopLogo * u,
                borderRadius: 3.5 * u,
                background: T.chipBg,
                color: T.chipText,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 6.5 * u,
                fontWeight: 700,
              }}
            >
              {face ? (
                // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
                <img src={face[0].src} width={face[0].w} height={face[0].h} />
              ) : (
                initialsOf(shop.name)
              )}
            </div>
          )}
          <div
            style={{
              marginTop: 3 * u,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontSize: name.size,
              fontWeight: 700,
              lineHeight: 1.1,
            }}
          >
            {drawn
              ? drawn.map((p, i) => (
                  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
                  <img key={i} src={p.src} width={p.w} height={p.h} style={{ marginTop: i ? 1.4 * u : 0 }} />
                ))
              : name.lines.map((line, i) => <div key={i}>{nb(line)}</div>)}
          </div>
        </div>

        {/* Call to action */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ fontSize: 6 * u, fontWeight: 700 }}>
            {nb("How was your visit?")}
          </div>
          <div style={{ marginTop: 1 * u, fontSize: 4.4 * u, color: T.accent }}>
            {nb("Scan & rate us")}
          </div>
          <div style={{ marginTop: 1.8 * u, display: "flex", gap: 1.2 * u }}>
            {[0, 1, 2, 3, 4].map((i) => (
              <Star key={i} size={6.5 * u} color={design ? T.accent : COLORS.brand} />
            ))}
          </div>
        </div>

        {/* QR code */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              padding: 4 * u,
              background: "#ffffff",
              borderRadius: 4 * u,
              border: `${0.8 * u}px solid ${design ? T.accent : COLORS.brand}`,
            }}
          >
            {brand && (
              // The trust badge: our logo and line, in the same white card as the code, directly above it.
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: qrSize * u, marginBottom: 1.8 * u }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 2 * u }}>
                  {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
                  <img src={brand.logo} width={8 * u} height={8 * u} style={{ borderRadius: 2 * u }} />
                  <div style={{ display: "flex", flexDirection: "column", fontSize: badgeFont, fontWeight: 700, lineHeight: 1.15, color: COLORS.ink }}>
                    {badgeLines.map((l, i) => (
                      <div key={i}>{nb(l)}</div>
                    ))}
                  </div>
                </div>
                <div style={{ width: "100%", height: 0.4 * u, marginTop: 1.7 * u, background: "#e7e5e4", display: "flex" }} />
              </div>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
            <img src={qr} width={qrSize * u} height={qrSize * u} />
          </div>
          {design ? (
            // on a design this line sits over the artwork, so it gets a soft backing to stay readable
            <div style={{ marginTop: 2.4 * u, display: "flex", padding: `${0.7 * u}px ${2.4 * u}px`, borderRadius: 99, background: `${design.pal.bg2}ee`, fontSize: 2.8 * u, color: T.ink }}>
              {nb("Point your phone camera at the code")}
            </div>
          ) : (
            <div style={{ marginTop: 2.4 * u, fontSize: 2.8 * u, color: T.muted, opacity: T.mutedOp }}>
              {nb("Point your phone camera at the code")}
            </div>
          )}
        </div>
      </div>

      {/* Footer band */}
      <div
        style={{
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: `${3.2 * u}px ${6 * u}px`,
          background: design ? T.accent : COLORS.brand,
          color: design ? T.accentText : "#ffffff",
        }}
      >
        <div style={{ fontSize: 3.6 * u, fontWeight: 700 }}>{nb("Takes 10 seconds · No app needed")}</div>
      </div>
      {art?.fg && (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
        <img src={art.fg} width={width} height={height0} style={layer} />
      )}
    </div>
  );
}

/** Render the poster to PNG bytes. */
export async function renderPosterPng({ shop, url, preview = false, design: designId = null, brand = null }) {
  const width = preview ? PREVIEW_WIDTH : PRINT_WIDTH;
  const height = Math.round(width * Math.SQRT2);
  const [fonts, svg, logo] = await Promise.all([loadFonts(), qrSvg(url), logoDataUri(shop.logoUrl)]);
  const qr = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

  const design = designId ? indianDesignById(designId) : null;
  const art = design ? posterArt(design, width) : null;
  const u = width / 100;
  const drawn = await nameArt(nameLayout(shop.name, u), design ? design.pal.text : COLORS.ink, 84 * u);
  const face = drawn && !logo ? await nameArt({ lines: [initialsOf(shop.name)], size: 6.5 * u }, design ? design.pal.accentText : COLORS.brandDark, 11 * u) : null;
  const image = new ImageResponse(<Poster shop={shop} url={url} qr={qr} logo={logo} width={width} design={design} art={art} brand={brand} drawn={drawn} face={face} />, {
    width,
    height,
    fonts,
  });
  return Buffer.from(await image.arrayBuffer());
}

/**
 * Generating a poster takes seconds (drawing the image, then packing the PDF),
 * so finished files are kept in Next.js's data cache. The key includes
 * everything that changes the picture (shop details via updatedAt, the link,
 * the poster design version), and admin edits clear the shop's tag, so a
 * stale poster is never served. Stored as base64 because the cache holds JSON.
 */
function cachedFile(shop, url, parts, make) {
  const version = shop.updatedAt ? new Date(shop.updatedAt).getTime() : 0;
  return unstable_cache(
    async () => Buffer.from(await make()).toString("base64"),
    ["poster", POSTER_DESIGN, shop.slug, String(version), url, ...parts],
    { tags: [shopTag(shop.slug)], revalidate: 30 * 24 * 60 * 60 }
  )().then((b64) => Buffer.from(b64, "base64"));
}

const brandPart = (brand) => (brand ? [`brand-${brand.key}`] : []);
const printPng = (shop, url, design, brand) => cachedFile(shop, url, ["png", "print", ...(design ? [design] : []), ...brandPart(brand)], () => renderPosterPng({ shop, url, design, brand }));

async function makeFile(shop, url, format, size, preview, design, brand = null) {
  if (format === "qr") return cachedFile(shop, url, ["qr"], () => qrPng(url));
  if (format === "png") {
    return preview ? cachedFile(shop, url, ["png", "preview", ...(design ? [design] : []), ...brandPart(brand)], () => renderPosterPng({ shop, url, preview: true, design, brand })) : printPng(shop, url, design, brand);
  }
  // PDFs reuse the cached print image, so each paper size only pays for packing.
  return cachedFile(shop, url, ["pdf", size, ...(design ? [design] : []), ...brandPart(brand)], async () => {
    const png = await printPng(shop, url, design, brand);
    const [w, h] = POSTER_SIZES[size].pt;
    const pdf = await PDFDocument.create();
    pdf.setTitle(`${shop.name} – rating poster`);
    pdf.setCreator("Review Booster");
    const page = pdf.addPage([w, h]);
    const img = await pdf.embedPng(png);
    page.drawImage(img, { x: 0, y: 0, width: w, height: h });
    return Buffer.from(await pdf.save());
  });
}

/**
 * Build the download response for GET …/qr.
 * Query: format=pdf|png|qr (default pdf), size=a4|a5|a6, preview=1, inline=1,
 * warm=1 (prepare and cache the file, reply 204 with no body).
 */
export async function posterResponse(req, shop, ratingUrl) {
  const q = new URL(req.url).searchParams;
  const format = ["pdf", "png", "qr"].includes(q.get("format")) ? q.get("format") : "pdf";
  const size = POSTER_SIZES[q.get("size")] ? q.get("size") : "a4";
  const preview = q.get("preview") === "1";
  const inline = preview || q.get("inline") === "1";
  const design = indianDesignById(q.get("design") || "") ? q.get("design") : null; // anything else is the classic poster

  // The "Nearby Deals" badge above the QR, only for a shop the admin switched it on for (the "QR code only" picture is never branded).
  // If the badge can't be read for any reason, the poster is still served, just without it (the QR must never fail because of a badge).
  const b = shop.brandRatingPoster && format !== "qr" ? await getPosterBrand().catch((err) => { console.error("[poster] the badge is unavailable:", err?.message); return null; }) : null;
  const brand = b && { text: b.text.en, logo: b.logo, key: b.key };
  const body = await makeFile(shop, ratingUrl, format, size, preview, design, brand);
  if (q.get("warm") === "1") return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

  const [type, filename] =
    format === "qr"
      ? ["image/png", `qr-${shop.slug}.png`]
      : format === "png"
        ? ["image/png", `rating-poster-${shop.slug}${design ? `-${design}` : ""}.png`]
        : ["application/pdf", `rating-poster-${shop.slug}${design ? `-${design}` : ""}-${size}.pdf`];

  return new Response(body, {
    headers: {
      "Content-Type": type,
      "Content-Length": String(body.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      // Previews are versioned (?v=…), so the browser can keep them.
      "Cache-Control": preview ? "private, max-age=86400" : "private, no-store",
    },
  });
}
