// Generates every app icon from two vector drawings (no fonts, no photos), so they can be re-made any time:
//   node scripts/generate-icons.mjs
//
// OWNER app (Review Booster): a speech bubble holding a gold star, on a warm amber gradient. "Reviews", at a glance.
// CONSUMER app (Nearby Deals): a map pin with a % cut out of it, on an emerald gradient. "Discounts near me", at a glance.
//
// Each icon comes in the three shapes phones ask for:
//   any       rounded square on transparency (Android install dialog, browser tab, in-app cards)
//   maskable  full-bleed square, drawing kept inside the middle 80% (Android crops it to a circle / squircle / etc.)
//   apple     full-bleed square (iPhone rounds the corners itself)
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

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

/** OWNER: speech bubble with a star. Drawn on a 512 grid, centred on (256, 256). */
function ownerArt() {
  // Bubble: rounded body plus a tail at the bottom-left, as one white shape.
  const bubble = "M168 104 H344 A78 78 0 0 1 422 182 V294 A78 78 0 0 1 344 372 H248 L168 442 V372 A78 78 0 0 1 90 294 V182 A78 78 0 0 1 168 104 Z";
  // Star centred in the body of the bubble (centre 256, 238).
  const R = 96, r = 41, cx = 256, cy = 242;
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (-90 + i * 36) * (Math.PI / 180);
    const d = i % 2 ? r : R;
    return `${(cx + d * Math.cos(a)).toFixed(1)},${(cy + d * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  return `
    <defs>
      <linearGradient id="ob" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#fff1d6"/></linearGradient>
      <linearGradient id="os" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#ffc83d"/><stop offset="0.6" stop-color="#f59e0b"/><stop offset="1" stop-color="#e07b00"/></linearGradient>
      ${shadow("osh", 16, 15, "#7a3300", 0.38)}
      ${shadow("ost", 5, 5, "#8a3b00", 0.3)}
    </defs>
    <g filter="url(#osh)"><path d="${bubble}" fill="url(#ob)" stroke="url(#ob)" stroke-width="6" stroke-linejoin="round"/></g>
    <g filter="url(#ost)"><polygon points="${pts}" fill="url(#os)" stroke="url(#os)" stroke-width="22" stroke-linejoin="round"/></g>
    <path d="M168 104 H344 A78 78 0 0 1 422 182" fill="none" stroke="#fff" stroke-opacity="0.9" stroke-width="3" stroke-linecap="round" transform="translate(0 2)"/>`;
}

/** CONSUMER: map pin with a % cut out of its head. */
function nearbyArt() {
  const pin = "M256 450 C214 402 134 322 134 226 A122 122 0 0 1 378 226 C378 322 298 402 256 450 Z";
  return `
    <defs>
      <linearGradient id="np" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e2f8ee"/></linearGradient>
      ${shadow("nsh", 16, 14, "#022c22", 0.42)}
    </defs>
    <ellipse cx="256" cy="456" rx="64" ry="13" fill="#022c22" opacity="0.28"/>
    <g filter="url(#nsh)"><path d="${pin}" fill="url(#np)" stroke="url(#np)" stroke-width="6" stroke-linejoin="round"/></g>
    <g fill="#059669" stroke="none">
      <circle cx="217" cy="186" r="25"/>
      <circle cx="295" cy="266" r="25"/>
    </g>
    <path d="M300 170 L212 282" stroke="#059669" stroke-width="22" stroke-linecap="round"/>`;
}

/** One SVG at 512 × 512. `scale` shrinks the drawing around the centre (for the maskable safe zone). */
function svg({ id, colours, art, rounded, scale }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>${backdrop(id, colours, rounded)}</defs>
  ${bgLayers(id)}
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${art}</g>
</svg>`;
}

const APPS = {
  owner: {
    colours: ["#ffd166", "#f59e0b", "#d97706"],
    art: ownerArt,
    // [file, pixels, shape]
    files: [
      ["public/icons/icon-192.png", 192, "any"],
      ["public/icons/icon-512.png", 512, "any"],
      ["public/icons/maskable-512.png", 512, "maskable"],
      ["public/icons/apple-touch-icon.png", 180, "apple"],
      ["public/icon.png", 128, "any"],
    ],
  },
  nearby: {
    colours: ["#34d399", "#10b981", "#047857"],
    art: nearbyArt,
    files: [
      ["public/icons/nearby-192.png", 192, "any"],
      ["public/icons/nearby-512.png", 512, "any"],
      ["public/icons/nearby-maskable-512.png", 512, "maskable"],
      ["public/icons/nearby-apple-touch.png", 180, "apple"],
    ],
  },
};

const SHAPES = { any: { rounded: true, scale: 0.96 }, maskable: { rounded: false, scale: 0.8 }, apple: { rounded: false, scale: 0.94 } };

for (const [id, app] of Object.entries(APPS)) {
  for (const [file, px, shape] of app.files) {
    const source = svg({ id, colours: app.colours, art: app.art(), ...SHAPES[shape] });
    await writeFile(file, await sharp(Buffer.from(source), { density: 288 }).resize(px, px).png({ compressionLevel: 9, palette: true, quality: 92, effort: 10, dither: 1 }).toBuffer());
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
