// The Nearby Deals advertisement picture, drawn in the admin's browser (so Hindi / Gujarati and emoji come out right).
// The preview, the download and the shared file are the same drawing. Browser only.
import QRCode from "qrcode";
import { drawOffer } from "./nearbyOfferCanvas.js";
import { PROMO_SHAPES, PROMO_THEMES, shortLink } from "./nearbyPromoCore.js";
import { brandHeight, drawBrandBadge } from "./posterBrandCanvas.js";

const FONT = `system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Noto Sans Gujarati", "Nirmala UI", "Helvetica Neue", Arial, "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;

function wrapLines(ctx, text, maxW) {
  const lines = [];
  let cur = "";
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    if (ctx.measureText(word).width > maxW) {
      if (cur) lines.push(cur);
      cur = "";
      for (const ch of Array.from(word)) {
        if (cur && ctx.measureText(cur + ch).width > maxW) {
          lines.push(cur);
          cur = "";
        }
        cur += ch;
      }
      continue;
    }
    const next = cur ? `${cur} ${word}` : word;
    if (cur && ctx.measureText(next).width > maxW) {
      lines.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

const rr = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
};

/** The biggest font size (from `start` down to `min`) where the text fits in `maxLines` lines. */
function fitText(ctx, text, weight, start, min, maxW, maxLines) {
  let size = start;
  for (;;) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    const lines = wrapLines(ctx, text, maxW);
    if (lines.length <= maxLines || size <= min) return { size, lines: lines.slice(0, Math.max(maxLines, 1)) };
    size -= 4;
  }
}

function drawQr(ctx, url, x, y, box) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "Q" });
  const n = qr.modules.size;
  // `box` includes the empty margin a scanner needs around a QR code (4 squares each side); whole pixels keep the squares sharp.
  const cell = Math.max(1, Math.floor(box / (n + 8)));
  const size = cell * n;
  const ox = x + (box - size) / 2;
  const oy = y + (box - size) / 2;
  ctx.fillStyle = "#111827";
  for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.modules.get(r, q)) ctx.fillRect(ox + q * cell, oy + r * cell, cell, cell);
}

/** The white card with the QR code, "scan to open" and the link. Returns its height. */
function qrCard(ctx, T, o, x, y, w, scale, draw = true) {
  const pad = 18 * scale;
  const qrBox = w - pad * 2;
  const labelSize = 40 * scale;
  ctx.font = `800 ${labelSize}px ${FONT}`;
  const labelLines = wrapLines(ctx, o.scan, w - pad * 2).slice(0, 2);
  const link = shortLink(o.url);
  let linkSize = 30 * scale;
  ctx.font = `600 ${linkSize}px ${FONT}`;
  while (ctx.measureText(link).width > w - pad * 2 && linkSize > 12 * scale) {
    linkSize -= 1;
    ctx.font = `600 ${linkSize}px ${FONT}`;
  }
  const bh = brandHeight(o.brand, scale); // the "Nearby Deals" badge, directly above the code (0 when the shop doesn't have it)
  const h = pad + bh + qrBox + 22 * scale + labelLines.length * labelSize * 1.2 + 10 * scale + linkSize * 1.3 + pad * 0.8;
  if (!draw) return h;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.28)";
  ctx.shadowBlur = 40 * scale;
  ctx.shadowOffsetY = 14 * scale;
  ctx.fillStyle = "#ffffff";
  rr(ctx, x, y, w, h, 40 * scale);
  ctx.fill();
  ctx.restore();
  if (o.brand) drawBrandBadge(ctx, o.brand, x + w / 2, y + pad * 0.9, w - pad * 2, scale);
  drawQr(ctx, o.url, x + pad, y + pad + bh, qrBox);
  let ty = y + pad + bh + qrBox + 22 * scale;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = T.dark;
  ctx.font = `800 ${labelSize}px ${FONT}`;
  for (const l of labelLines) {
    ctx.fillText(l, x + w / 2, ty);
    ty += labelSize * 1.2;
  }
  ty += 10 * scale;
  ctx.fillStyle = "#57534e";
  ctx.font = `600 ${linkSize}px ${FONT}`;
  ctx.fillText(link, x + w / 2, ty);
  return h;
}

function pill(ctx, text, cx, y, size, bg, fg, align = "center") {
  ctx.font = `800 ${size}px ${FONT}`;
  const w = ctx.measureText(text).width + size * 1.8;
  const h = size * 2;
  const x = align === "left" ? cx : cx - w / 2;
  ctx.fillStyle = bg;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + size * 0.9, y + h / 2 + size * 0.04);
  return { w, h };
}

function background(ctx, T, w, h) {
  const g = ctx.createLinearGradient(0, 0, w * 0.35, h);
  g.addColorStop(0, T.stops[0]);
  g.addColorStop(0.55, T.stops[1]);
  g.addColorStop(1, T.stops[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // soft rings and dots for depth
  ctx.strokeStyle = "rgba(255,255,255,0.09)";
  ctx.lineWidth = Math.max(2, w / 360);
  for (let i = 1; i <= 5; i++) {
    ctx.beginPath();
    ctx.arc(w * 0.95, h * 0.04, i * w * 0.16, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  ctx.beginPath();
  ctx.arc(w * 0.04, h * 0.97, w * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  const gap = w / 28;
  for (let r = 0; r < 4; r++) for (let q = 0; q < 6; q++) {
    ctx.beginPath();
    ctx.arc(w * 0.06 + q * gap, h * 0.035 + r * gap, w / 330, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Draw the advertisement.
 * o = { shape, theme, headline, sub, chips: string[], scan, foot, url }
 */
export function drawPromo(canvas, o) {
  if (o.theme === "offer" && o.offer) return drawOffer(canvas, o); // the loud red "Special offer" design has its own layout
  const S = PROMO_SHAPES[o.shape] || PROMO_SHAPES.square;
  const T = PROMO_THEMES[o.theme] || PROMO_THEMES.sky;
  const { w, h } = S;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  background(ctx, T, w, h);
  ctx.textBaseline = "top";

  if (o.shape === "wide") {
    const u = h / 630;
    const left = 64 * u;
    const colW = w * 0.55 - left;
    const qrW = 400 * u;
    const qrX = w - qrW - 64 * u;
    const head = fitText(ctx, o.headline, 900, 76 * u, 40 * u, colW, 3);
    ctx.font = `500 ${30 * u}px ${FONT}`;
    const sub = wrapLines(ctx, o.sub, colW).slice(0, 3);
    const total = 62 * u + 30 * u + head.lines.length * head.size * 1.12 + 22 * u + sub.length * 30 * u * 1.3;
    let y = Math.max(40 * u, (h - 30 * u - total) / 2);
    pill(ctx, "🏷️ NEARBY DEALS", left, y, 22 * u, "#ffffff", T.dark, "left");
    y += 62 * u + 30 * u;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${head.size}px ${FONT}`;
    for (const l of head.lines) {
      ctx.fillText(l, left, y);
      y += head.size * 1.12;
    }
    y += 22 * u;
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.font = `500 ${30 * u}px ${FONT}`;
    for (const l of sub) {
      ctx.fillText(l, left, y);
      y += 30 * u * 1.3;
    }
    ctx.font = `700 ${22 * u}px ${FONT}`;
    ctx.fillStyle = T.accent;
    ctx.textBaseline = "bottom";
    ctx.fillText(o.foot, left, h - 34 * u);
    const ch = qrCard(ctx, T, o, qrX, 0, qrW, u * 0.8, false);
    qrCard(ctx, T, o, qrX, (h - ch) / 2, qrW, u * 0.8);
    return;
  }

  // Portrait and square: badge, headline, line, (three points), QR card, footer.
  const u = w / 1080;
  const tall = o.shape !== "square";
  const maxW = w * 0.84;
  const cx = w / 2;
  const head = fitText(ctx, o.headline, 900, (tall ? 112 : 88) * u, 52 * u, maxW, tall ? 4 : 3);
  const subSize = (tall ? 42 : 36) * u;
  ctx.font = `500 ${subSize}px ${FONT}`;
  const sub = wrapLines(ctx, o.sub, maxW).slice(0, 3);
  const chipSize = 38 * u;
  const chips = tall ? o.chips : [];
  const badgeH = 40 * u * 2;
  const gap = (tall ? 54 : 34) * u;
  const footSize = 32 * u;
  // The QR card takes what is left, but never more than 62% of the width and never so small it can't be scanned.
  const fixed = badgeH + gap + head.lines.length * head.size * 1.12 + gap * 0.6 + sub.length * subSize * 1.3 + (chips.length ? gap * 0.8 + chips.length * chipSize * 2.5 : 0) + gap + footSize * 1.4 + gap * 1.2;
  let qrW = w * (tall ? 0.62 : 0.44);
  const cardH = (cw) => qrCard(ctx, T, o, 0, 0, cw, u * (cw / (w * 0.5)), false);
  while (qrW > w * 0.3 && fixed + cardH(qrW) > h * 0.95) qrW -= 10 * u;
  const total = fixed - gap * 1.2 + cardH(qrW);
  let y = Math.max(40 * u, (h - total - footSize * 1.4 - gap * 1.2) / 2);

  const b = pill(ctx, "🏷️ NEARBY DEALS", 0, -1000, 40 * u, "#fff", "#fff"); // measure only
  pill(ctx, "🏷️ NEARBY DEALS", cx - b.w / 2, y, 40 * u, "#ffffff", T.dark, "left");
  y += badgeH + gap;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 ${head.size}px ${FONT}`;
  for (const l of head.lines) {
    ctx.fillText(l, cx, y);
    y += head.size * 1.12;
  }
  y += gap * 0.6;
  ctx.fillStyle = "rgba(255,255,255,0.93)";
  ctx.font = `500 ${subSize}px ${FONT}`;
  for (const l of sub) {
    ctx.fillText(l, cx, y);
    y += subSize * 1.3;
  }
  if (chips.length) {
    y += gap * 0.8;
    for (const c of chips) {
      ctx.font = `700 ${chipSize}px ${FONT}`;
      const cw = ctx.measureText(c).width + chipSize * 1.8;
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      rr(ctx, cx - cw / 2, y, cw, chipSize * 2.1, chipSize);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(c, cx, y + chipSize * 1.05 + chipSize * 0.04);
      ctx.textBaseline = "top";
      y += chipSize * 2.5;
    }
  }
  y += gap;
  const ch = qrCard(ctx, T, o, cx - qrW / 2, y, qrW, u * (qrW / (w * 0.5)));
  y += ch + gap * 1.2;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = T.accent;
  ctx.font = `700 ${footSize}px ${FONT}`;
  ctx.fillText(o.foot, cx, Math.min(y, h - footSize * 2));
}

/** The advertisement as a JPEG file. */
export function promoFile(o, fileName = "nearby-deals.jpg") {
  const canvas = document.createElement("canvas");
  drawPromo(canvas, o);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ? new File([b], fileName, { type: "image/jpeg" }) : null), "image/jpeg", 0.92));
}
