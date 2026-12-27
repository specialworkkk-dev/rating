// The "Nearby Deals" badge drawn above the QR on the Nearby Deals posters (browser only: it draws on a canvas).
// brand = { text: string (the line, already in the poster's language), img: HTMLImageElement | null }.
import { splitBrandLine } from "./posterBrandCore.js";

const FONT = `system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Noto Sans Gujarati", "Nirmala UI", "Helvetica Neue", Arial, sans-serif`;

const LOGO = 84; // the logo is this many units tall (a unit is 1/1080 of a poster's width)
const GAP = 14; // above and below the thin line under the badge
export const BADGE_UNITS = LOGO + GAP * 2 + 3; // the badge's whole height in units, always the same so a poster can reserve room for it

/** The badge's height for a card drawn at this scale (0 when there is no badge). Fixed, so layouts can make room before drawing. */
export const brandHeight = (brand, scale) => (brand ? BADGE_UNITS * scale : 0);

/** Load the logo; resolves to the picture, or null when it can't be read (the badge is then drawn with the words only). */
export function loadBrandImage(src) {
  return new Promise((resolve) => {
    if (!src || typeof Image === "undefined") return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Draw the badge centred on `cx`, starting at `y`, no wider than `maxW`: the logo, then the line (one or two rows), then a thin line.
 * `scale` is the card's drawing scale. Returns its height (same as brandHeight()).
 */
export function drawBrandBadge(ctx, brand, cx, y, maxW, scale) {
  if (!brand) return 0;
  const L = LOGO * scale;
  const gap = 20 * scale;
  const lines = splitBrandLine(brand.text);
  const textMax = Math.max(40 * scale, maxW - (brand.img ? L + gap : 0));
  let fs = (lines.length > 1 ? 34 : 38) * scale;
  const widest = () => Math.max(...lines.map((l) => ctx.measureText(l).width));
  for (;;) {
    ctx.font = `800 ${fs}px ${FONT}`;
    if (widest() <= textMax || fs <= 14 * scale) break;
    fs -= 1;
  }
  const textW = widest();
  const total = (brand.img ? L + gap : 0) + textW;
  let x = cx - total / 2;
  if (brand.img) {
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, L, L, L * 0.22);
    else ctx.rect(x, y, L, L);
    ctx.clip();
    ctx.drawImage(brand.img, x, y, L, L);
    ctx.restore();
    x += L + gap;
  }
  ctx.fillStyle = "#111827";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const lh = fs * 1.18;
  let ty = y + L / 2 - ((lines.length - 1) * lh) / 2;
  for (const l of lines) {
    ctx.fillText(l, x, ty);
    ty += lh;
  }
  ctx.fillStyle = "#e5e7eb";
  ctx.fillRect(cx - maxW / 2, y + L + GAP * scale, maxW, Math.max(1, 3 * scale));
  return brandHeight(brand, scale);
}
