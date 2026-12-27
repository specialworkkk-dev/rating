// The "Special offer" picture for the Nearby Deals app: a loud red-and-gold poster with a big scan call, the QR on a white card and a
// starburst badge. Drawn in the browser (so Hindi / Gujarati and emoji come out right). Browser only.
// The QR keeps a clear white margin on every side and nothing is ever drawn over it, so it scans from a phone camera.
import QRCode from "qrcode";
import { PROMO_SHAPES, shortLink } from "./nearbyPromoCore.js";
import { brandHeight, drawBrandBadge } from "./posterBrandCanvas.js";

const FONT = `system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Noto Sans Gujarati", "Nirmala UI", "Helvetica Neue", Arial, "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;

const BADGE_SCALE = 1.15; // the badge is drawn a little larger than the card's own unit, so the logo is easy to see

const rr = (c, x, y, w, h, r) => {
  c.beginPath();
  if (c.roundRect) c.roundRect(x, y, w, h, r);
  else c.rect(x, y, w, h);
};

/** A small repeatable random number generator, so the confetti is the same every time the picture is drawn. */
function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function burstPath(c, cx, cy, R, points, inner) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (Math.PI * i) / points - Math.PI / 2;
    const r = i % 2 ? R * inner : R;
    c.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  c.closePath();
}

/** Big outlined letters with a stepped shadow (the poster look). `x` is the anchor for the current textAlign. */
function bigText(c, t, x, y, size, fill, edge, depth) {
  c.font = `900 ${size}px ${FONT}`;
  c.lineJoin = "round";
  c.miterLimit = 2;
  c.strokeStyle = edge;
  c.lineWidth = size * 0.15;
  c.fillStyle = edge;
  for (let d = depth; d > 0; d -= 2) {
    c.strokeText(t, x, y + d);
    c.fillText(t, x, y + d);
  }
  c.strokeText(t, x, y);
  c.fillStyle = fill;
  c.fillText(t, x, y);
}

/** The biggest size (from `start` down) at which `t` fits `maxW`. */
function fit(c, t, weight, start, maxW) {
  let size = start;
  for (;;) {
    c.font = `${weight} ${size}px ${FONT}`;
    if (c.measureText(t).width <= maxW || size < 18) return size;
    size -= 3;
  }
}

function background(c, w, h, gx, gy) {
  const bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#7f1d1d");
  bg.addColorStop(0.35, "#dc2626");
  bg.addColorStop(0.75, "#ea580c");
  bg.addColorStop(1, "#b91c1c");
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(gx, gy);
  const N = 28;
  for (let i = 0; i < N; i += 2) {
    c.save();
    c.rotate(((Math.PI * 2) / N) * i);
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, Math.hypot(w, h), -Math.PI / N, Math.PI / N);
    c.closePath();
    c.fillStyle = "rgba(253,224,71,0.13)";
    c.fill();
    c.restore();
  }
  c.restore();
  const glow = c.createRadialGradient(gx, gy, 0, gx, gy, w * 0.75);
  glow.addColorStop(0, "rgba(253,224,71,0.55)");
  glow.addColorStop(0.5, "rgba(253,224,71,0.10)");
  glow.addColorStop(1, "rgba(253,224,71,0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
  const rnd = seeded(7);
  const cols = ["#fde047", "#ffffff", "#67e8f9", "#f9a8d4", "#a7f3d0"];
  const u = w / 1080;
  for (let i = 0; i < Math.round(60 + (w * h) / 22000); i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const s = (8 + rnd() * 16) * u;
    c.save();
    c.translate(x, y);
    c.rotate(rnd() * 6.28);
    c.fillStyle = cols[i % cols.length];
    c.globalAlpha = 0.85;
    if (i % 3 === 0) {
      c.beginPath();
      c.arc(0, 0, s / 2, 0, 7);
      c.fill();
    } else c.fillRect(-s / 2, -s / 4, s, s / 2);
    c.restore();
  }
}

/** The yellow ribbon. Returns its height. */
function ribbon(c, text, cx, y, size, tilt = -0.035, align = "center", left = 0) {
  c.font = `900 ${size}px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const rw = c.measureText(text).width + size * 2.6;
  const rh = size * 1.9;
  const mx = align === "left" ? left + rw / 2 + size * 0.7 : cx;
  c.save();
  c.translate(mx, y + rh / 2);
  c.rotate(tilt);
  c.shadowColor = "rgba(0,0,0,0.35)";
  c.shadowBlur = size * 0.45;
  c.shadowOffsetY = size * 0.18;
  c.fillStyle = "#fde047";
  c.beginPath();
  c.moveTo(-rw / 2 - size * 0.7, 0);
  c.lineTo(-rw / 2, -rh / 2);
  c.lineTo(rw / 2, -rh / 2);
  c.lineTo(rw / 2 + size * 0.7, 0);
  c.lineTo(rw / 2, rh / 2);
  c.lineTo(-rw / 2, rh / 2);
  c.closePath();
  c.fill();
  c.shadowColor = "transparent";
  c.lineWidth = size * 0.11;
  c.strokeStyle = "#7f1d1d";
  c.stroke();
  c.fillStyle = "#7f1d1d";
  c.fillText(text, 0, size * 0.04);
  c.restore();
  return rh;
}

/** The white card with the QR on it (red corner brackets around it, label and link under it). Returns { h }. */
function qrCard(c, o, qr, x, y, cw, u, tall) {
  const pad = cw * 0.035;
  const qrBox = cw - pad * 2;
  const labelH = (tall ? 108 : 74) * u;
  const bh = brandHeight(o.brand, u * BADGE_SCALE); // the "Nearby Deals" badge inside the card, directly above the code
  const ch = pad + bh + qrBox + labelH;
  const bd = 14 * u;
  c.save();
  c.shadowColor = "rgba(0,0,0,.45)";
  c.shadowBlur = 40 * u;
  c.shadowOffsetY = 18 * u;
  const gold = c.createLinearGradient(0, y, 0, y + ch);
  gold.addColorStop(0, "#fde047");
  gold.addColorStop(1, "#f59e0b");
  c.fillStyle = gold;
  rr(c, x - bd, y - bd, cw + bd * 2, ch + bd * 2, 54 * u);
  c.fill();
  c.restore();
  c.fillStyle = "#ffffff";
  rr(c, x, y, cw, ch, 42 * u);
  c.fill();
  // The QR: a 4-square quiet zone on every side (white), whole pixels per square so the edges stay sharp.
  const n = qr.modules.size;
  const cell = Math.max(1, Math.floor(qrBox / (n + 8)));
  const qs = cell * n;
  if (o.brand) drawBrandBadge(c, o.brand, x + cw / 2, y + pad * 0.9, cw - pad * 2, u * BADGE_SCALE);
  const qx = x + pad + (qrBox - qs) / 2;
  const qy = y + pad + bh + (qrBox - qs) / 2;
  c.fillStyle = "#111827";
  for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.modules.get(r, q)) c.fillRect(qx + q * cell, qy + r * cell, cell, cell);
  // Corner brackets, outside the quiet zone, so they never touch the code.
  const m = cell * 4.6;
  const bl = qs * 0.14;
  c.strokeStyle = "#dc2626";
  c.lineWidth = 10 * u;
  c.lineCap = "round";
  for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const px = qx - m + sx * (qs + m * 2);
    const py = qy - m + sy * (qs + m * 2);
    const dx = sx ? -1 : 1;
    const dy = sy ? -1 : 1;
    c.beginPath();
    c.moveTo(px, py + dy * bl);
    c.lineTo(px, py);
    c.lineTo(px + dx * bl, py);
    c.stroke();
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  const cx = x + cw / 2;
  const ls = fit(c, o.offer.card, 900, (tall ? 40 : 30) * u, cw - pad * 2);
  c.fillStyle = "#7f1d1d";
  c.font = `900 ${ls}px ${FONT}`;
  c.fillText(o.offer.card, cx, y + pad + bh + qrBox + labelH * 0.36);
  const link = shortLink(o.url);
  const ks = fit(c, link, 600, (tall ? 26 : 20) * u, cw - pad * 2);
  c.fillStyle = "#6b7280";
  c.font = `600 ${ks}px ${FONT}`;
  c.fillText(link, cx, y + pad + bh + qrBox + labelH * 0.76);
  return { h: ch, bd };
}

/** The starburst badge, three lines (small, BIG, small). */
function badge(c, lines, bx, by, bR, u) {
  c.save();
  c.translate(bx, by);
  c.rotate(0.22);
  c.shadowColor = "rgba(0,0,0,.4)";
  c.shadowBlur = 20 * u;
  c.shadowOffsetY = 8 * u;
  burstPath(c, 0, 0, bR, 14, 0.82);
  c.fillStyle = "#fde047";
  c.fill();
  c.shadowColor = "transparent";
  c.lineWidth = 7 * u;
  c.strokeStyle = "#7f1d1d";
  c.stroke();
  burstPath(c, 0, 0, bR * 0.78, 14, 0.9);
  c.fillStyle = "#dc2626";
  c.fill();
  c.textAlign = "center";
  c.textBaseline = "middle";
  const inner = bR * 1.15;
  const [a, b, d] = lines.map((t) => String(t || ""));
  const sa = fit(c, a, 900, bR * 0.24, inner);
  c.fillStyle = "#fde047";
  c.font = `900 ${sa}px ${FONT}`;
  c.fillText(a, 0, -bR * 0.42);
  const sb = fit(c, b, 900, bR * 0.62, inner);
  c.fillStyle = "#ffffff";
  c.font = `900 ${sb}px ${FONT}`;
  c.fillText(b, 0, bR * 0.02);
  const sd = fit(c, d, 900, bR * 0.26, inner);
  c.fillStyle = "#fde047";
  c.font = `900 ${sd}px ${FONT}`;
  c.fillText(d, 0, bR * 0.45);
  c.restore();
}

function chipsRow(c, chips, cx, y, size) {
  c.font = `800 ${size}px ${FONT}`;
  c.textBaseline = "middle";
  c.textAlign = "center";
  const widths = chips.map((t) => c.measureText(t).width + size * 1.6);
  const gap = size * 0.5;
  const total = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1);
  let px = cx - total / 2;
  chips.forEach((t, i) => {
    c.fillStyle = "rgba(127,29,29,0.85)";
    rr(c, px, y, widths[i], size * 2, size);
    c.fill();
    c.fillStyle = "#ffffff";
    c.fillText(t, px + widths[i] / 2, y + size * 1.04);
    px += widths[i] + gap;
  });
}

/**
 * Draw the "Special offer" picture.
 * o = { shape, url, offer: { ribbon, l1, l2, sub, scanNow, card, badge: [3], chips: [3], foot } }
 */
export function drawOffer(canvas, o) {
  const S = PROMO_SHAPES[o.shape] || PROMO_SHAPES.square;
  const { w, h } = S;
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  const W = o.offer;
  const qr = QRCode.create(o.url, { errorCorrectionLevel: "Q" });

  if (o.shape === "wide") {
    const u = h / 630;
    background(c, w, h, w * 0.76, h * 0.5);
    const left = 56 * u;
    // The card first: as tall as fits (label + link line under the code), its width follows.
    const labelH = 74 * u * 0.8;
    const bh = brandHeight(o.brand, u * 0.8 * BADGE_SCALE);
    let cw = Math.min(w * 0.4, ((h - 70 * u) - labelH - bh) / 0.965);
    cw = Math.max(cw, 220 * u);
    const cardH = cw * 0.035 + (cw - cw * 0.07) + labelH + bh;
    const cardX = w - 60 * u - cw;
    const cardY = (h - cardH) / 2;
    const bR = Math.min(96 * u, Math.max(56 * u, cardX * 0.16));
    const colW = Math.max(300 * u, cardX - bR * 1.9 - left);
    let y = 34 * u;
    y += ribbon(c, W.ribbon, 0, y, 28 * u, -0.03, "left", left) + 22 * u;
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    const s1 = fit(c, W.l1, 900, 150 * u, colW);
    y += s1 * 0.82;
    bigText(c, W.l1, left, y, s1, "#ffffff", "#7f1d1d", 9 * u);
    const s2 = fit(c, W.l2, 900, 96 * u, colW);
    y += s2 * 1.12;
    bigText(c, W.l2, left, y, s2, "#fde047", "#7f1d1d", 9 * u);
    y += 52 * u;
    const ss = fit(c, W.sub, 700, 30 * u, colW);
    c.font = `700 ${ss}px ${FONT}`;
    c.fillStyle = "#ffffff";
    c.shadowColor = "rgba(0,0,0,0.4)";
    c.shadowBlur = 8 * u;
    c.fillText(W.sub, left, y);
    c.shadowColor = "transparent";
    const fs = fit(c, W.foot, 800, 24 * u, colW);
    c.font = `800 ${fs}px ${FONT}`;
    c.fillStyle = "#fde047";
    c.textBaseline = "bottom";
    c.fillText(W.foot, left, h - 30 * u);
    c.textBaseline = "alphabetic";
    qrCard(c, o, qr, cardX, cardY, cw, u * 0.8, false);
    badge(c, W.badge, cardX - bR * 0.78, cardY + bh + bR * 0.75, bR, u * 0.8); // beside the code, below the "Nearby Deals" badge
    return;
  }

  // Portrait and square
  const u = w / 1080;
  const tall = h / w > 1.3;
  const cx = w / 2;
  background(c, w, h, cx, h * 0.55);
  let y = (tall ? 70 : 38) * u;
  y += ribbon(c, W.ribbon, cx, y, (tall ? 54 : 34) * u) + (tall ? 44 : 14) * u;
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  const s1 = fit(c, W.l1, 900, (tall ? 190 : 112) * u, w * 0.8);
  y += s1 * 0.85;
  bigText(c, W.l1, cx, y, s1, "#ffffff", "#7f1d1d", 12 * u);
  const s2 = fit(c, W.l2, 900, (tall ? 135 : 88) * u, w * 0.86);
  y += s2 * 1.12;
  bigText(c, W.l2, cx, y, s2, "#fde047", "#7f1d1d", 12 * u);
  y += (tall ? 64 : 34) * u;
  const subSize = fit(c, W.sub, 700, (tall ? 46 : 30) * u, w * 0.88);
  c.font = `700 ${subSize}px ${FONT}`;
  c.fillStyle = "#ffffff";
  c.shadowColor = "rgba(0,0,0,0.4)";
  c.shadowBlur = 8 * u;
  c.shadowOffsetY = 3 * u;
  c.fillText(W.sub, cx, y);
  c.shadowColor = "transparent";
  c.shadowOffsetY = 0;
  y += (tall ? 50 : 22) * u;

  // "scan now" bubble pointing at the card
  const ps = (tall ? 44 : 28) * u;
  c.font = `900 ${ps}px ${FONT}`;
  const pw = c.measureText(W.scanNow).width + ps * 2.2;
  const ph = ps * 1.9;
  c.fillStyle = "#ffffff";
  c.shadowColor = "rgba(0,0,0,.3)";
  c.shadowBlur = 16 * u;
  c.shadowOffsetY = 6 * u;
  rr(c, cx - pw / 2, y, pw, ph, ph / 2);
  c.fill();
  c.shadowColor = "transparent";
  c.shadowOffsetY = 0;
  c.fillStyle = "#dc2626";
  c.textBaseline = "middle";
  c.fillText(W.scanNow, cx, y + ph / 2 + ps * 0.04);
  c.beginPath();
  c.moveTo(cx - ps * 0.5, y + ph - 2 * u);
  c.lineTo(cx + ps * 0.5, y + ph - 2 * u);
  c.lineTo(cx, y + ph + ps * 0.55);
  c.closePath();
  c.fillStyle = "#ffffff";
  c.fill();
  y += ph + ps * 0.75;

  // A square picture has no room for the three "chips" as well as the badge above the code, so with the badge the chips make way.
  const squareBrand = Boolean(o.brand) && !tall;
  const foot = (squareBrand ? 120 : tall ? 330 : 200) * u;
  const bh = brandHeight(o.brand, u * BADGE_SCALE);
  let cw = Math.min(w * (tall ? 0.66 : 0.5), (h - y - foot - 20 * u - bh) * (tall ? 0.9 : 0.86));
  cw = Math.max(cw, w * 0.3);
  const cardX = cx - cw / 2;
  const { h: ch, bd } = qrCard(c, o, qr, cardX, y, cw, u, tall);
  const side = (w - cw) / 2;
  const bR = Math.min((tall ? 150 : 104) * u, (side - bd) / 1.85); // beside the card, never over the code
  badge(c, W.badge, cardX + cw + bR * 0.78, y + bh + bR * 0.55, bR, u); // beside the code, below the "Nearby Deals" badge

  let fy = y + ch + bd + (tall ? 58 : 34) * u;
  const cs = (tall ? 34 : 26) * u;
  if (squareBrand) fy = y + ch + bd + 8 * u;
  else {
    chipsRow(c, W.chips, cx, fy, cs);
    fy += cs * 2 + (tall ? 40 : 22) * u;
  }
  const fs = fit(c, W.foot, 800, (tall ? 36 : 28) * u, w * 0.92);
  c.fillStyle = "#fde047";
  c.font = `800 ${fs}px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.shadowColor = "rgba(0,0,0,.4)";
  c.shadowBlur = 6 * u;
  c.fillText(W.foot, cx, Math.min(fy + 28 * u, h - 22 * u));
  c.shadowColor = "transparent";
}
