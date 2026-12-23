// Generates every app icon from two vector drawings (no fonts, no photos), so they can be re-made any time:
//   node scripts/generate-icons.mjs
//
// OWNER app (Review Booster) and CONSUMER app (Nearby Deals): one bold picture each, on a rich gradient. Several designs live
// in DESIGNS below so they can be compared side by side; `PICK` says which one each app uses.
//
// Each icon comes in the three shapes phones ask for:
//   any       rounded square on transparency (Android install dialog, browser tab, in-app cards)
//   maskable  full-bleed square, drawing kept inside the middle 80% (Android crops it to a circle / squircle / etc.)
//   apple     full-bleed square (iPhone rounds the corners itself)
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const sharp = createRequire(import.meta.url)("sharp");

const shadow = (id, dy, blur, colour, opacity) => `
  <filter id="${id}" x="-30%" y="-30%" width="160%" height="170%" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceAlpha" stdDeviation="${blur}"/>
    <feOffset dy="${dy}" result="o"/>
    <feFlood flood-color="${colour}" flood-opacity="${opacity}"/>
    <feComposite in2="o" operator="in"/>
    <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>`;

/** Background shared by both icons: a diagonal gradient, a soft light from the top-left and a gentle dark at the bottom. */
const backdrop = (id, [c0, c1, c2], rounded) => `
  <linearGradient id="${id}-g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${c0}"/><stop offset="0.55" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>
  </linearGradient>
  <radialGradient id="${id}-l" cx="0.22" cy="0.12" r="0.75">
    <stop offset="0" stop-color="#fff" stop-opacity="0.38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="${id}-d" x1="0" y1="0.55" x2="0" y2="1">
    <stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.16"/>
  </linearGradient>
  <clipPath id="${id}-c"><rect width="512" height="512" rx="${rounded ? 118 : 0}"/></clipPath>`;

const bgLayers = (id) => `
  <g clip-path="url(#${id}-c)">
    <rect width="512" height="512" fill="url(#${id}-g)"/>
    <rect width="512" height="512" fill="url(#${id}-l)"/>
    <rect width="512" height="512" fill="url(#${id}-d)"/>
  </g>`;

const starPoints = (cx, cy, R, r, n = 5, rot = -90) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (rot + i * (180 / n)) * (Math.PI / 180);
    const d = i % 2 ? r : R;
    return `${(cx + d * Math.cos(a)).toFixed(1)},${(cy + d * Math.sin(a)).toFixed(1)}`;
  }).join(" ");

/** A four-point sparkle. */
const sparkle = (x, y, s, fill = "#fff", op = 1) =>
  `<path d="M${x} ${y - s} C${x + s * 0.12} ${y - s * 0.28} ${x + s * 0.28} ${y - s * 0.12} ${x + s} ${y} C${x + s * 0.28} ${y + s * 0.12} ${x + s * 0.12} ${y + s * 0.28} ${x} ${y + s} C${x - s * 0.12} ${y + s * 0.28} ${x - s * 0.28} ${y + s * 0.12} ${x - s} ${y} C${x - s * 0.28} ${y - s * 0.12} ${x - s * 0.12} ${y - s * 0.28} ${x} ${y - s} Z" fill="${fill}" opacity="${op}"/>`;

/** OWNER "star": one huge glossy gold star with sparkles. Gold on a deep violet is the strongest contrast there is. */
function ownerStar() {
  const cx = 256, cy = 268;
  const outer = starPoints(cx, cy, 176, 78);
  const mid = starPoints(cx, cy, 150, 64);
  return `
    <defs>
      <linearGradient id="gs" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="#fff4b8"/><stop offset="0.35" stop-color="#ffd23d"/><stop offset="0.75" stop-color="#ffa400"/><stop offset="1" stop-color="#ff8200"/></linearGradient>
      <linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe47a"/><stop offset="1" stop-color="#e67700"/></linearGradient>
      <linearGradient id="gh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      ${shadow("gsh", 20, 18, "#12013d", 0.55)}
    </defs>
    <g filter="url(#gsh)">
      <polygon points="${outer}" fill="url(#gr)" stroke="url(#gr)" stroke-width="30" stroke-linejoin="round"/>
    </g>
    <polygon points="${mid}" fill="url(#gs)" stroke="url(#gs)" stroke-width="26" stroke-linejoin="round"/>
    <polygon points="${starPoints(cx, cy - 8, 108, 46)}" fill="url(#gh)" stroke="url(#gh)" stroke-width="12" stroke-linejoin="round" opacity="0.55"/>
    ${sparkle(110, 118, 40)}${sparkle(414, 150, 26)}${sparkle(398, 404, 18, "#fff", 0.9)}`;
}

/** OWNER "bubble": the amber speech bubble, made larger and bolder (the first design, strengthened). */
function ownerBubble() {
  const bubble = "M150 82 H362 A92 92 0 0 1 454 174 V292 A92 92 0 0 1 362 384 H262 L160 468 V384 A92 92 0 0 1 58 292 V174 A92 92 0 0 1 150 82 Z";
  return `
    <defs>
      <linearGradient id="bb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#ffeccb"/></linearGradient>
      <linearGradient id="bs" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#ffd23d"/><stop offset="0.55" stop-color="#ff9f00"/><stop offset="1" stop-color="#ef6c00"/></linearGradient>
      ${shadow("bsh", 18, 16, "#6b2500", 0.45)}
      ${shadow("bst", 6, 6, "#8a3300", 0.35)}
    </defs>
    <g filter="url(#bsh)"><path d="${bubble}" fill="url(#bb)" stroke="url(#bb)" stroke-width="8" stroke-linejoin="round"/></g>
    <g filter="url(#bst)"><polygon points="${starPoints(256, 238, 118, 50)}" fill="url(#bs)" stroke="url(#bs)" stroke-width="26" stroke-linejoin="round"/></g>`;
}

/** CONSUMER "hot": a bold white pin with a big % on a hot coral-to-orange gradient (the colours of a sale). */
function nearbyHot() {
  const pin = "M256 456 C206 404 118 324 118 224 A138 138 0 0 1 394 224 C394 324 306 404 256 456 Z";
  return `
    <defs>
      <linearGradient id="hp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#ffe9e0"/></linearGradient>
      <linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a3c"/><stop offset="1" stop-color="#e11d48"/></linearGradient>
      ${shadow("hsh", 18, 15, "#4a0412", 0.5)}
    </defs>
    <ellipse cx="256" cy="464" rx="70" ry="13" fill="#4a0412" opacity="0.3"/>
    <g filter="url(#hsh)"><path d="${pin}" fill="url(#hp)" stroke="url(#hp)" stroke-width="6" stroke-linejoin="round"/></g>
    <g fill="url(#hg)"><circle cx="206" cy="176" r="35"/><circle cx="306" cy="274" r="35"/></g>
    <path d="M314 158 L198 292" stroke="url(#hg)" stroke-width="31" stroke-linecap="round"/>
    ${sparkle(420, 112, 34, "#fff", 0.95)}${sparkle(96, 150, 20, "#fff", 0.85)}`;
}

/**
 * CONSUMER "pin": the same look as the owner logo (white tile, deep indigo, lavender, green swoosh): an indigo map pin with a white % in it,
 * a green tick badge, and the green swoosh underneath. Drawn here as vectors, so it is sharp at any size.
 */
function nearbyPin() {
  const pin = "M256 438 C204 384 120 308 120 214 A136 136 0 0 1 392 214 C392 308 308 384 256 438 Z";
  return `
    <defs>
      <linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f1273"/><stop offset="1" stop-color="#1c0650"/></linearGradient>
      <linearGradient id="sw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#00b81c"/><stop offset="0.5" stop-color="#00c615"/><stop offset="1" stop-color="#009a18"/></linearGradient>
      <linearGradient id="sw2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2bdc3f"/><stop offset="1" stop-color="#00a317"/></linearGradient>
    </defs>
    <ellipse cx="256" cy="430" rx="188" ry="46" fill="url(#sw)"/>
    <ellipse cx="256" cy="434" rx="146" ry="27" fill="url(#sw2)" opacity="0.8"/>
    <path d="M86 420 C130 388 210 378 290 384" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity="0.85"/>
    <path d="${pin}" fill="url(#pg)" stroke="#fff" stroke-width="12" stroke-linejoin="round"/>
    <circle cx="256" cy="212" r="84" fill="#fff"/>
    <g fill="#2f1273"><circle cx="223" cy="180" r="19"/><circle cx="289" cy="244" r="19"/></g>
    <path d="M294 168 L218 256" stroke="#2f1273" stroke-width="18" stroke-linecap="round"/>
    <circle cx="384" cy="118" r="44" fill="#fff"/>
    <circle cx="384" cy="118" r="35" fill="#00b81c"/>
    <path d="M366 119 L380 133 L404 104" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** Which design each app uses, and the three colours of its gradient. `plain` = a clean white tile (no gradient or shading). */
const DESIGNS = {
  nearbyPin: { art: nearbyPin, colours: ["#ffffff", "#ffffff", "#ffffff"], plain: true },
  ownerStar: { art: ownerStar, colours: ["#8b5cf6", "#6d28d9", "#3b0f8c"] },
  ownerBubble: { art: ownerBubble, colours: ["#ffcf3a", "#ff9800", "#f2590a"] },
  nearbyHot: { art: nearbyHot, colours: ["#ff9a3d", "#ff4d4f", "#c4123f"] },
};
export const PICK = { owner: "ownerLogo", nearby: "nearbyPin" };

/** One SVG at 512 × 512. `scale` shrinks the drawing around the centre (for the maskable safe zone). */
function svg({ id, colours, art, rounded, scale, plain }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>${backdrop(id, colours, rounded)}</defs>
  ${plain ? `<rect width="512" height="512" rx="${rounded ? 118 : 0}" fill="#fff"/>` : bgLayers(id)}
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${art}</g>
</svg>`;
}

const FILES = {
  owner: [
    // [file, pixels, shape]
    ["public/icons/icon-192.png", 192, "any"],
    ["public/icons/icon-512.png", 512, "any"],
    ["public/icons/maskable-512.png", 512, "maskable"],
    ["public/icons/apple-touch-icon.png", 180, "apple"],
    ["public/icon.png", 128, "any"],
  ],
  nearby: [
    ["public/icons/nearby-192.png", 192, "any"],
    ["public/icons/nearby-512.png", 512, "any"],
    ["public/icons/nearby-maskable-512.png", 512, "maskable"],
    ["public/icons/nearby-apple-touch.png", 180, "apple"],
  ],
};

export const SHAPES = { any: { rounded: true, scale: 0.96 }, maskable: { rounded: false, scale: 0.8 }, apple: { rounded: false, scale: 0.94 } };
export const designSvg = (name, shape) => svg({ id: name, colours: DESIGNS[name].colours, art: DESIGNS[name].art(), plain: !!DESIGNS[name].plain, ...SHAPES[shape] });
export const toPng = (source, px) => sharp(Buffer.from(source), { density: 288 }).resize(px, px).png({ compressionLevel: 9, palette: true, quality: 92, effort: 10, dither: 1 }).toBuffer();

/**
 * The OWNER logo (calendar, bars, tick, megaphone, green swoosh) is a picture, kept at scripts/assets/owner-logo.png.
 * It is put on a clean white tile in the three shapes. How wide the logo is: wide on the rounded tile, smaller on the
 * maskable one (Android may cut a circle out of the middle).
 */
const LOGO_WIDTH = { any: 392, maskable: 290, apple: 384 };
export async function ownerPng(shape, px) {
  const logo = await sharp("scripts/assets/owner-logo.png").resize({ width: LOGO_WIDTH[shape], kernel: "lanczos3" }).sharpen({ sigma: 0.7 }).png().toBuffer();
  const meta = await sharp(logo).metadata();
  const base = sharp({ create: { width: 512, height: 512, channels: 4, background: "#ffffff" } })
    .composite([{ input: logo, left: Math.round((512 - meta.width) / 2), top: Math.round((512 - meta.height) / 2) }]);
  let out = await base.png().toBuffer();
  if (shape === "any") {
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" rx="118" fill="#fff"/></svg>`);
    out = await sharp(out).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  }
  return sharp(out).resize(px, px, { kernel: "lanczos3" }).png({ compressionLevel: 9, palette: true, quality: 95, effort: 10, dither: 0.6 }).toBuffer();
}

// Only when run directly (so a preview script can import the designs without writing the real icons).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [app, files] of Object.entries(FILES)) {
    for (const [file, px, shape] of files) {
      await writeFile(file, PICK[app] === "ownerLogo" ? await ownerPng(shape, px) : await toPng(designSvg(PICK[app], shape), px));
      console.log("wrote", file);
    }
  }

  // The rating page carries the site icon inside its HTML (one request fewer for customers): a 64 px copy of public/icon.png.
  const small = await sharp("public/icon.png").resize(64, 64).png({ compressionLevel: 9, palette: true }).toBuffer();
  await writeFile(
    "lib/inlineIcon.js",
    `// The site icon as a data URI, so the customer rating page doesn't need a\n// separate request for it (every request counts towards Vercel's allowance).\n// Same image as public/icon.png. Regenerate with: node scripts/generate-icons.mjs\nexport const INLINE_ICON = "data:image/png;base64,${small.toString("base64")}";\n`
  );
  console.log("wrote lib/inlineIcon.js", small.length, "bytes");
}
