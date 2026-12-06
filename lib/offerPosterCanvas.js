// Draws an offer poster (shop name, offer, valid-till, counter code, QR) on a
// <canvas> in the owner's own browser. Doing it there, not on the server, means
// the phone's fonts draw Hindi / Gujarati / Marathi (and emoji) correctly, and
// nothing is uploaded or stored. Browser only.
import QRCode from "qrcode";
import { BRAND } from "@/lib/brand";
import { POSTER_FORMATS, POSTER_THEMES } from "@/lib/offerPosterConfig";

// System fonts: the browser falls back per letter to the phone's Devanagari,
// Gujarati and emoji fonts.
const FONT = `system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif`;

const dateFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
/** "Sun, 14 Dec" for a YYYY-MM-DD day, or null. */
const validTillLabel = (endsOn) => (endsOn ? dateFmt.format(new Date(`${endsOn}T12:00:00+05:30`)) : null);

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // so the canvas can still be saved
    const timer = setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const graphemes = (s) =>
  typeof Intl !== "undefined" && Intl.Segmenter ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s), (x) => x.segment) : Array.from(s);

/** Break text into lines that fit `maxW` with the context's current font. Honours the owner's own line breaks. */
function wrap(ctx, text, maxW) {
  const lines = [];
  for (const para of text.split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = "";
    const push = () => {
      if (line) lines.push(line);
      line = "";
    };
    for (const word of words) {
      if (ctx.measureText(word).width > maxW) {
        // A single very long word: break it between letters (never inside one).
        push();
        for (const g of graphemes(word)) {
          if (line && ctx.measureText(line + g).width > maxW) push();
          line += g;
        }
        continue;
      }
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxW) {
        push();
        line = word;
      } else line = next;
    }
    push();
  }
  return lines;
}

/** Text with extra letter spacing, centred on cx (works in every browser). */
function fillSpaced(ctx, text, cx, y, spacing) {
  const chars = graphemes(text);
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let x = cx - total / 2;
  const prev = ctx.textAlign;
  ctx.textAlign = "left";
  chars.forEach((c, i) => {
    ctx.fillText(c, x, y);
    x += widths[i] + spacing;
  });
  ctx.textAlign = prev;
  return total;
}

function drawQr(ctx, url, x, y, size, color) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "Q" });
  const n = qr.modules.size;
  const cell = size / n;
  ctx.fillStyle = color;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.modules.get(r, c)) ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
}

/**
 * Draw the poster and return the canvas.
 * @param {{shopName:string, logoUrl?:string|null, text:string, endsOn?:string, code?:string, theme?:string, format?:string, qrUrl?:string|null}} o
 */
export async function drawOfferPoster({ shopName, logoUrl, text, endsOn, code, theme = "warm", format = "story", qrUrl }) {
  const t = POSTER_THEMES[theme] || POSTER_THEMES.warm;
  const { width: W, height: H } = POSTER_FORMATS[format] || POSTER_FORMATS.story;
  const story = format === "story";
  const u = W / 100;
  if (document.fonts?.ready) await document.fonts.ready;
  const logo = logoUrl ? await loadImage(logoUrl) : null;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "alphabetic";
  const font = (size, weight = 700) => {
    ctx.font = `${weight} ${Math.round(size * u)}px ${FONT}`;
  };

  // Background and soft circles
  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = t.deco;
  ctx.beginPath();
  ctx.arc(W + 8 * u, 8 * u, 30 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-2 * u, H + 2 * u, 28 * u, 0, Math.PI * 2);
  ctx.fill();

  const padTop = (story ? 7 : 4.6) * u;
  const padBottom = (story ? 4.5 : 3.2) * u;
  ctx.textAlign = "center";

  // ── Header: logo + shop name ──
  const logoSize = (story ? 12 : 9) * u;
  const name = shopName.trim();
  let nameSize = 4.6;
  font(nameSize);
  while (ctx.measureText(name).width > 64 * u && nameSize > 2.4) {
    nameSize -= 0.2;
    font(nameSize);
  }
  let shown = name;
  while (ctx.measureText(shown).width > 64 * u && shown.length > 4) shown = `${shown.slice(0, -2)}…`;
  const nameW = ctx.measureText(shown).width;
  const gap = 2.4 * u;
  const rowX = (W - (logoSize + gap + nameW)) / 2;
  if (logo) {
    ctx.save();
    roundRect(ctx, rowX, padTop, logoSize, logoSize, 2.6 * u);
    ctx.clip();
    // cover-fit the logo into the square
    const s = Math.max(logoSize / logo.naturalWidth, logoSize / logo.naturalHeight);
    const w = logo.naturalWidth * s;
    const h = logo.naturalHeight * s;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(rowX, padTop, logoSize, logoSize);
    ctx.drawImage(logo, rowX + (logoSize - w) / 2, padTop + (logoSize - h) / 2, w, h);
    ctx.restore();
  } else {
    ctx.fillStyle = t.pillBg;
    roundRect(ctx, rowX, padTop, logoSize, logoSize, 2.6 * u);
    ctx.fill();
    ctx.fillStyle = t.pillText;
    font(story ? 4.4 : 3.6);
    const initials = Array.from(name.split(/\s+/).slice(0, 2), (w) => Array.from(w)[0] || "").join("").toUpperCase();
    ctx.fillText(initials, rowX + logoSize / 2, padTop + logoSize / 2 + 1.5 * u);
  }
  ctx.fillStyle = t.text;
  font(nameSize);
  ctx.textAlign = "left";
  ctx.fillText(shown, rowX + logoSize + gap, padTop + logoSize / 2 + nameSize * u * 0.34);
  ctx.textAlign = "center";
  const headerBottom = padTop + logoSize;

  // ── Footer: QR + "Made with" (measured first so the offer gets the space left) ──
  const qrSize = (story ? 19 : 13) * u;
  const cardPad = 1.6 * u;
  const madeH = 1.9 * u;
  const footerH = (qrUrl ? qrSize + cardPad * 2 + 2.4 * u : 0) + madeH;
  const footerTop = H - padBottom - footerH;

  // ── Middle: choose the biggest offer text that fits ──
  const gapA = (story ? 4.4 : 2.6) * u; // pill → text
  const gapB = (story ? 4 : 2.2) * u; // text → valid till
  const gapC = (story ? 4.4 : 2.6) * u; // → code
  const pillH = 5.2 * u;
  const validTill = validTillLabel(endsOn);
  const validH = 3.2 * u * 1.2;
  const codeH = code ? 1.8 * u * 2 + 2.3 * u * 1.2 + 0.6 * u + 6 * u * 1.05 : 0;
  const room = footerTop - headerBottom - (story ? 12 : 9) * u; // breathing space above and below
  const maxW = 84 * u;
  const maxLines = story ? 9 : 5;
  const sizes = [];
  for (let s = story ? 10.5 : 8.6; s >= 3.4; s -= 0.4) sizes.push(s);
  let size = sizes[sizes.length - 1];
  let lines = [];
  let total = 0;
  for (const s of sizes) {
    font(s);
    const l = wrap(ctx, text.trim(), maxW);
    const h = pillH + gapA + l.length * s * u * 1.22 + (validTill ? gapB + validH : 0) + (code ? gapC + codeH : 0);
    size = s;
    lines = l;
    total = h;
    if (l.length <= maxLines && h <= room) break;
  }
  let y = headerBottom + (footerTop - headerBottom - total) / 2;

  // Pill
  font(2.8);
  const pillText = "SPECIAL OFFER";
  const pillTextW = Array.from(pillText).reduce((a, c) => a + ctx.measureText(c).width + 0.5 * u, -0.5 * u);
  const pillW = pillTextW + 7.2 * u;
  ctx.fillStyle = t.pillBg;
  roundRect(ctx, (W - pillW) / 2, y, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.fillStyle = t.pillText;
  fillSpaced(ctx, pillText, W / 2, y + pillH / 2 + 1 * u, 0.5 * u);
  y += pillH + gapA;

  // Offer text
  ctx.fillStyle = t.text;
  font(size);
  const lh = size * u * 1.22;
  for (const l of lines) {
    ctx.fillText(l, W / 2, y + lh * 0.78);
    y += lh;
  }

  // Valid till
  if (validTill) {
    y += gapB;
    ctx.fillStyle = t.accent;
    font(3.2);
    ctx.fillText(`Valid till ${validTill}`, W / 2, y + 3.2 * u * 0.95);
    y += validH;
  }

  // Counter code
  if (code) {
    y += gapC;
    font(6);
    const codeW = Array.from(code).reduce((a, c) => a + ctx.measureText(c).width + 0.6 * u, -0.6 * u);
    font(2.3, 400);
    const capW = ctx.measureText("Show this code at the counter").width;
    const boxW = Math.max(codeW, capW) + 10 * u;
    const bx = (W - boxW) / 2;
    ctx.fillStyle = t.boxBg;
    roundRect(ctx, bx, y, boxW, codeH, 3 * u);
    ctx.fill();
    ctx.strokeStyle = t.boxBorder;
    ctx.lineWidth = 0.5 * u;
    ctx.setLineDash([1.6 * u, 1 * u]);
    roundRect(ctx, bx + 0.25 * u, y + 0.25 * u, boxW - 0.5 * u, codeH - 0.5 * u, 3 * u);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = t.boxText;
    ctx.globalAlpha = 0.75;
    font(2.3, 400);
    ctx.fillText("Show this code at the counter", W / 2, y + 1.8 * u + 2.3 * u * 0.95);
    ctx.globalAlpha = 1;
    font(6);
    fillSpaced(ctx, code, W / 2, y + 1.8 * u + 2.3 * u * 1.2 + 0.6 * u + 6 * u * 0.88, 0.6 * u);
  }

  // QR + caption
  let fy = footerTop;
  if (qrUrl) {
    font(3.2);
    const l1 = "Scan to get our";
    const l2 = "offers on your phone";
    const capW2 = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width);
    const card = qrSize + cardPad * 2;
    const rowW = card + 3 * u + capW2;
    const x0 = (W - rowW) / 2;
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, x0, fy, card, card, 2 * u);
    ctx.fill();
    drawQr(ctx, qrUrl, x0 + cardPad, fy + cardPad, qrSize, "#1c1917");
    ctx.fillStyle = t.text;
    ctx.textAlign = "left";
    font(3.2);
    ctx.fillText(l1, x0 + card + 3 * u, fy + card / 2 - 0.4 * u);
    ctx.fillText(l2, x0 + card + 3 * u, fy + card / 2 + 3.6 * u);
    ctx.textAlign = "center";
    fy += card + 2.4 * u;
  }
  ctx.fillStyle = t.muted;
  font(1.9, 400);
  ctx.fillText(`Made with ${BRAND.name}`, W / 2, fy + madeH * 0.85);

  return canvas;
}

/** The poster as a PNG blob. */
export async function offerPosterBlob(opts) {
  const canvas = await drawOfferPoster(opts);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn’t make the poster"))), "image/png"));
}
