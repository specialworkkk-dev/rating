// Draws an offer banner on a <canvas>, in the owner's own browser. Drawing
// there (not on the server) means the phone's fonts shape Hindi / Gujarati
// text and emoji correctly, and nothing is uploaded or stored. Browser only.
//
// Every layout uses the same building blocks (photo, offer badge, headline
// column, shop chip), so any layout works with or without a photo, in any of
// the three sizes.
import QRCode from "qrcode";
import { BRAND } from "@/lib/brand";
import { categoryById, luminance, SIZES, shade, withAlpha } from "@/lib/bannerConfig";

export const FONT_STACK = `"RBGeist", system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif`;

// ───────────────────────── small helpers ─────────────────────────

const TAU = Math.PI * 2;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const graphemes = (s) =>
  typeof Intl !== "undefined" && Intl.Segmenter ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s), (x) => x.segment) : Array.from(s);

function roundedRect(ctx, x, y, w, h, r) {
  const [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r];
  const m = Math.min(w, h) / 2;
  const c = (v) => Math.max(0, Math.min(v, m));
  ctx.beginPath();
  ctx.moveTo(x + c(tl), y);
  ctx.lineTo(x + w - c(tr), y);
  ctx.arcTo(x + w, y, x + w, y + c(tr), c(tr));
  ctx.lineTo(x + w, y + h - c(br));
  ctx.arcTo(x + w, y + h, x + w - c(br), y + h, c(br));
  ctx.lineTo(x + c(bl), y + h);
  ctx.arcTo(x, y + h, x, y + h - c(bl), c(bl));
  ctx.lineTo(x, y + c(tl));
  ctx.arcTo(x, y, x + c(tl), y, c(tl));
  ctx.closePath();
}

function polygon(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** Break text into lines that fit `maxW` with the context's current font; honours the owner's own line breaks. */
function wrap(ctx, text, maxW) {
  const lines = [];
  for (const para of String(text).split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = "";
    const push = () => {
      if (line) lines.push(line);
      line = "";
    };
    for (const word of words) {
      if (ctx.measureText(word).width > maxW) {
        push(); // one very long word: break between letters, never inside one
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

function ellipsize(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  const g = graphemes(text);
  while (g.length > 1 && ctx.measureText(`${g.join("")}…`).width > maxW) g.pop();
  return `${g.join("")}…`;
}

// ───────────────────────── drawing context ─────────────────────────

function makeCtx(canvas, o) {
  const size = SIZES[o.size] || SIZES.story;
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext("2d");
  const W = size.w;
  const H = size.h;
  const u = Math.min(W, H) / 100; // 1u = 1% of the shorter side
  const orient = W > H * 1.2 ? "wide" : H > W * 1.2 ? "tall" : "square";
  const cat = categoryById(o.category);
  const c = { ctx, W, H, u, orient, o, p: o.palette, cat, seed: 7 };
  c.font = (sizeU, weight = 700) => {
    ctx.font = `${weight} ${Math.round(sizeU * u)}px ${FONT_STACK}`;
  };
  return c;
}

function background(c, angle = 0.8) {
  const { ctx, W, H, p } = c;
  const dx = Math.cos(angle) * 0.5;
  const dy = Math.sin(angle) * 0.5;
  const g = ctx.createLinearGradient(W * (0.5 - dx), H * (0.5 - dy), W * (0.5 + dx), H * (0.5 + dy));
  g.addColorStop(0, p.bg1);
  g.addColorStop(1, p.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/** Faint business-themed emoji scattered over the background. */
function decor(c, alpha = 0.1, count = 14, area = null) {
  const { ctx, W, H, u, cat } = c;
  const r = rng(c.seed * 977 + cat.id.length);
  const a = area || { x: 0, y: 0, w: W, h: H };
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < count; i++) {
    const size = (6 + r() * 8) * u;
    ctx.save();
    ctx.translate(a.x + r() * a.w, a.y + r() * a.h);
    ctx.rotate((r() - 0.5) * 0.9);
    ctx.font = `${Math.round(size)}px ${FONT_STACK}`;
    ctx.fillText(cat.decor[i % cat.decor.length], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/** Brightness boost for dark photos (skipped where the browser has no canvas filters). */
function withFilter(c, fn) {
  const { ctx, o } = c;
  if (o.brighten && "filter" in ctx) {
    ctx.save();
    ctx.filter = "brightness(1.18) contrast(1.06) saturate(1.08)";
    fn();
    ctx.restore();
  } else fn();
}

/** The owner's photo (cover-fit, with zoom / move), or business art when there is no photo. */
function photo(c, rect, clip) {
  const { ctx, u, o, p, cat } = c;
  ctx.save();
  ctx.beginPath();
  clip();
  ctx.clip();
  const { x, y, w, h } = rect;
  const img = o.photo;
  if (img) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const z = Math.max(1, o.photoPos?.zoom || 1);
    const s = Math.max(w / iw, h / ih) * z;
    const dw = iw * s;
    const dh = ih * s;
    const px = Math.max(-1, Math.min(1, o.photoPos?.x || 0));
    const py = Math.max(-1, Math.min(1, o.photoPos?.y || 0));
    const dx = x + (w - dw) / 2 - px * ((dw - w) / 2);
    const dy = y + (h - dh) / 2 - py * ((dh - h) / 2);
    withFilter(c, () => ctx.drawImage(img, dx, dy, dw, dh));
  } else {
    // No photo: a colourful panel with the business's emoji, so the layout still looks finished.
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, shade(p.accent, 0.1));
    g.addColorStop(1, p.bg2);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.beginPath();
    ctx.arc(x + w * 0.85, y + h * 0.15, Math.min(w, h) * 0.45, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + w * 0.1, y + h * 0.95, Math.min(w, h) * 0.38, 0, TAU);
    ctx.fill();
    const r = rng(c.seed + 31);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 6; i++) {
      const sz = Math.min(w, h) * (0.1 + r() * 0.08);
      ctx.font = `${Math.round(sz)}px ${FONT_STACK}`;
      const ang = (i / 6) * TAU + 0.4;
      ctx.fillText(cat.decor[i % cat.decor.length], x + w / 2 + Math.cos(ang) * w * 0.36, y + h / 2 + Math.sin(ang) * h * 0.36);
    }
    ctx.globalAlpha = 1;
    ctx.shadowColor = "rgba(0,0,0,0.3)";
    ctx.shadowBlur = 2.4 * u;
    ctx.shadowOffsetY = 0.8 * u;
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#000";
    ctx.font = `${Math.round(Math.min(w, h) * 0.42)}px ${FONT_STACK}`;
    ctx.fillText(cat.art || cat.emoji, x + w / 2, y + h / 2);
  }
  ctx.restore();
}

// ───────────────────────── badge ─────────────────────────

/** "UP TO 40% OFF" → { pre: "UP TO", big: "40%", post: "OFF" }; "BUY 1 GET 1" → { lines: ["BUY 1", "GET 1"] }. */
function splitBadge(text) {
  const toks = String(text).trim().toUpperCase().split(/\s+/).filter(Boolean);
  const idx = toks.findIndex((w) => /^(₹|RS\.?)?\d+([.,]\d+)?(%|₹)?\+?$/.test(w) && (/[%₹]/.test(w) || /^RS/.test(w) || w.replace(/\D/g, "").length >= 2));
  if (idx >= 0 && toks.length <= 4) return { pre: toks.slice(0, idx).join(" "), big: toks[idx], post: toks.slice(idx + 1).join(" ") };
  const n = toks.length <= 1 ? 1 : toks.length === 2 ? 2 : Math.min(3, Math.ceil(toks.length / 2));
  const per = Math.ceil(toks.length / n);
  const lines = [];
  for (let i = 0; i < toks.length; i += per) lines.push(toks.slice(i, i + per).join(" "));
  return { lines };
}

/** A starburst sticker with the offer in it ("20% OFF"). Radius r in px. */
function badge(c, cx, cy, r, text, { rot = 0 } = {}) {
  const { ctx, u, p } = c;
  if (!text || !text.trim()) return;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.30)";
  ctx.shadowBlur = 2.2 * u;
  ctx.shadowOffsetY = 0.9 * u;
  ctx.fillStyle = p.accent;
  const n = 16;
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2 + rot;
    const rr = i % 2 ? r * 0.88 : r;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = withAlpha(p.accentText, 0.4);
  ctx.lineWidth = Math.max(2, r * 0.025);
  ctx.setLineDash([r * 0.07, r * 0.06]);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.78, 0, TAU);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = p.accentText;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const maxW = r * 1.42;
  const fit = (str, startPx, weight = 800) => {
    let px = startPx;
    ctx.font = `${weight} ${px}px ${FONT_STACK}`;
    while (ctx.measureText(str).width > maxW && px > 8) {
      px -= 1;
      ctx.font = `${weight} ${px}px ${FONT_STACK}`;
    }
    return px;
  };
  const s = splitBadge(text);
  if (s.big) {
    const bigPx = fit(s.big, r * 0.62);
    const smallPx = Math.min(r * 0.22, bigPx * 0.45);
    const blocks = [];
    if (s.pre) blocks.push({ t: s.pre, px: fit(s.pre, smallPx), gap: 0.1 });
    blocks.push({ t: s.big, px: bigPx, big: true });
    if (s.post) blocks.push({ t: s.post, px: fit(s.post, smallPx * 1.15), gap: 0.1 });
    const total = blocks.reduce((a, b) => a + b.px * (b.big ? 0.78 : 0.95) + (b.gap || 0) * r, 0);
    let y = cy - total / 2;
    for (const b of blocks) {
      y += (b.gap || 0) * r;
      const h = b.px * (b.big ? 0.78 : 0.95);
      ctx.font = `800 ${b.px}px ${FONT_STACK}`;
      ctx.fillText(b.t, cx, y + h * (b.big ? 0.96 : 0.86));
      y += h;
    }
  } else {
    const lines = s.lines;
    const px = Math.min(...lines.map((l) => fit(l, (r * 0.36) / (lines.length > 2 ? 1.1 : 1))));
    const lh = px * 1.12;
    let y = cy - (lines.length * lh) / 2;
    ctx.font = `800 ${px}px ${FONT_STACK}`;
    for (const l of lines) {
      ctx.fillText(l, cx, y + lh * 0.82);
      y += lh;
    }
  }
  ctx.restore();
}

// ───────────────────────── shop chip, qr, buttons ─────────────────────────

/** White pill with the shop's logo and name, top-left of the banner. */
function shopChip(c, x, y, maxW) {
  const { ctx, u, o, p } = c;
  const name = (o.shopName || "").trim();
  if (!name) return;
  const h = 8.4 * u;
  const logo = 6.2 * u;
  c.font(3.1);
  const label = ellipsize(ctx, name, maxW - logo - 6.5 * u);
  const w = logo + 4.2 * u + ctx.measureText(label).width + 2.2 * u;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.22)";
  ctx.shadowBlur = 1.6 * u;
  ctx.shadowOffsetY = 0.5 * u;
  ctx.fillStyle = "rgba(255,255,255,0.96)";
  roundedRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.restore();
  const lx = x + (h - logo) / 2;
  const ly = y + (h - logo) / 2;
  if (o.logo) {
    ctx.save();
    roundedRect(ctx, lx, ly, logo, logo, logo / 2);
    ctx.clip();
    const iw = o.logo.naturalWidth || o.logo.width;
    const ih = o.logo.naturalHeight || o.logo.height;
    const s = Math.max(logo / iw, logo / ih);
    ctx.fillStyle = "#fff";
    ctx.fillRect(lx, ly, logo, logo);
    ctx.drawImage(o.logo, lx + (logo - iw * s) / 2, ly + (logo - ih * s) / 2, iw * s, ih * s);
    ctx.restore();
  } else {
    ctx.fillStyle = p.accent;
    ctx.beginPath();
    ctx.arc(lx + logo / 2, ly + logo / 2, logo / 2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = p.accentText;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    c.font(2.9);
    const ini = name.split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0] || "").join("").toUpperCase();
    ctx.fillText(ini, lx + logo / 2, ly + logo / 2 + 0.2 * u);
  }
  ctx.fillStyle = "#1c1917";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  c.font(3.1);
  ctx.fillText(label, lx + logo + 1.8 * u, y + h / 2 + 0.15 * u);
}

function drawQr(c, url, x, y, size) {
  const { ctx } = c;
  const qr = QRCode.create(url, { errorCorrectionLevel: "Q" });
  const n = qr.modules.size;
  const cell = size / n;
  ctx.fillStyle = "#1c1917";
  for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.modules.get(r, q)) ctx.fillRect(x + q * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
}

// ───────────────────────── headline column ─────────────────────────

/**
 * The text of the banner inside `r`: headline, button line, code and valid-till
 * date, then the QR and "Made with" line at the bottom. The headline gets the
 * biggest size that fits; the QR is dropped first if space is tight.
 */
function column(c, r, { align = "left", color, accent = true, meta = true, headMaxU, maxLines, footer = true } = {}) {
  const { ctx, u, o, p } = c;
  const L = align === "left";
  const x0 = L ? r.x : r.x + r.w / 2;
  const text = color || p.text;
  const muted = withAlpha(text.startsWith("#") ? text : "#ffffff", 0.72);
  const headline = (o.headline || "").trim();
  const cta = (o.cta || "").trim();
  const wantQr = footer && o.qrUrl;
  const brandOn = footer && o.showBrand;

  const qrS = (r.h > 78 * u ? 15 : 12.5) * u;
  const ctaH = cta ? 7 * u : 0;
  const codeH = meta && o.code ? 10 * u : 0;
  const validH = meta && o.validTill ? 3.8 * u : 0;
  const brandH = brandOn ? 2.9 * u : 0;
  const gap = 3.4 * u;

  const plan = (withQr) => {
    const qrH = withQr ? qrS + 2.4 * u : 0;
    const bottom = qrH + brandH + (qrH || brandH ? 2 * u : 0);
    const fixed = (cta ? ctaH + gap : 0) + (codeH ? codeH + gap * 0.7 : 0) + (validH ? validH + gap * 0.5 : 0);
    const avail = r.h - bottom - fixed - gap;
    return { qrH, bottom, fixed, avail };
  };
  let withQr = Boolean(wantQr);
  let pl = plan(withQr);
  if (withQr && pl.avail < 18 * u) {
    withQr = false;
    pl = plan(false);
  }

  // headline: biggest size that fits
  const maxU = headMaxU || (c.orient === "tall" ? 9.6 : 8.2);
  const lines = maxLines || (c.orient === "tall" ? 8 : 5);
  let size = maxU;
  let hl = [];
  for (;;) {
    c.font(size, 800);
    hl = wrap(ctx, headline, r.w);
    if ((hl.length <= lines && hl.length * size * 1.14 * u <= pl.avail) || size <= 3.3) break;
    size -= 0.3;
  }
  const headH = hl.length * size * 1.14 * u;

  const midH = headH + (cta ? gap + ctaH : 0) + (validH ? gap * 0.5 + validH : 0) + (codeH ? gap * 0.7 + codeH : 0);
  let y = r.y + Math.max(0, (r.h - pl.bottom - midH) / 2);

  ctx.textAlign = L ? "left" : "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = text;
  c.font(size, 800);
  for (const l of hl) {
    ctx.fillText(l, x0, y + size * u * 0.9);
    y += size * 1.14 * u;
  }

  if (cta) {
    y += gap;
    c.font(3.2, 800);
    const label = `${cta}  →`;
    const w = ctx.measureText(label).width + 8 * u;
    const bx = L ? x0 : x0 - w / 2;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = 1.8 * u;
    ctx.shadowOffsetY = 0.7 * u;
    ctx.fillStyle = accent ? p.accent : text;
    roundedRect(ctx, bx, y, w, ctaH, ctaH / 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = accent ? p.accentText : p.bg2;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, bx + w / 2, y + ctaH / 2 + 0.15 * u);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = L ? "left" : "center";
    y += ctaH;
  }

  if (validH) {
    y += gap * 0.5;
    c.font(3, 700);
    ctx.fillStyle = muted;
    ctx.fillText(`Valid till ${o.validTill}`, x0, y + 2.9 * u);
    y += validH;
  }

  if (codeH) {
    y += gap * 0.7;
    c.font(1.7, 700);
    let cap = "SHOW THIS CODE AT THE COUNTER";
    if (ctx.measureText(cap).width + 7 * u > r.w) cap = "SHOW AT COUNTER";
    const capW = ctx.measureText(cap).width;
    let codeU = 4.6;
    c.font(codeU, 800);
    while (ctx.measureText(o.code).width + 5 * u > r.w && codeU > 2.6) {
      codeU -= 0.2;
      c.font(codeU, 800);
    }
    const codeW = ctx.measureText(o.code).width;
    const w = Math.min(r.w, Math.max(capW, codeW) + 7 * u);
    const bx = L ? x0 : x0 - w / 2;
    const dark = luminance(text) > 0.55; // light text means a dark background
    ctx.fillStyle = dark ? withAlpha("#000000", 0.28) : "#ffffff";
    roundedRect(ctx, bx, y, w, codeH, 2.4 * u);
    ctx.fill();
    ctx.save();
    ctx.strokeStyle = dark ? withAlpha("#ffffff", 0.7) : p.accent;
    ctx.lineWidth = 0.45 * u;
    ctx.setLineDash([1.5 * u, 1 * u]);
    roundedRect(ctx, bx + 0.3 * u, y + 0.3 * u, w - 0.6 * u, codeH - 0.6 * u, 2.2 * u);
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = "center";
    ctx.fillStyle = dark ? "#ffffff" : "#1c1917";
    c.font(1.7, 700);
    ctx.globalAlpha = 0.75;
    ctx.fillText(cap, bx + w / 2, y + 3.2 * u);
    ctx.globalAlpha = 1;
    c.font(codeU, 800);
    ctx.fillText(o.code, bx + w / 2, y + 8 * u);
    ctx.textAlign = L ? "left" : "center";
    y += codeH;
  }

  // footer: QR + caption, then the "Made with" line
  let fy = r.y + r.h - pl.bottom + (pl.qrH || brandH ? 2 * u : 0);
  if (withQr) {
    const pad = 1.3 * u;
    const card = qrS + pad * 2;
    c.font(2.7, 800);
    const l1 = "Scan to follow";
    const l2 = "our offers";
    const capW2 = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width);
    const showCap = card + 2.6 * u + capW2 <= r.w;
    const rowW = showCap ? card + 2.6 * u + capW2 : card;
    const rx = L ? x0 : x0 - rowW / 2;
    ctx.fillStyle = "#ffffff";
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.2)";
    ctx.shadowBlur = 1.4 * u;
    roundedRect(ctx, rx, fy, card, card, 1.8 * u);
    ctx.fill();
    ctx.restore();
    drawQr(c, o.qrUrl, rx + pad, fy + pad, qrS);
    ctx.fillStyle = text;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    if (showCap) {
      ctx.fillText(l1, rx + card + 2.6 * u, fy + card / 2 - 0.2 * u);
      ctx.fillText(l2, rx + card + 2.6 * u, fy + card / 2 + 3 * u);
    }
    fy += card + 2.4 * u;
  }
  if (brandOn) {
    c.font(1.8, 600);
    ctx.fillStyle = muted;
    ctx.textAlign = L ? "left" : "center";
    ctx.fillText(`Made with ${BRAND.name}`, x0, fy + 2 * u);
  }
  return { headline: size };
}

// ───────────────────────── layouts ─────────────────────────

const LAYOUT = {};

// Photo on top (tall) or on the right (square, wide); the offer badge overlaps its edge.
LAYOUT.hero = (c) => {
  const { ctx, W, H, u, orient } = c;
  background(c);
  decor(c, 0.07, 10);
  if (orient === "tall") {
    const ph = H * 0.45;
    photo(c, { x: 0, y: 0, w: W, h: ph }, () => roundedRect(ctx, 0, 0, W, ph, [0, 0, 9 * u, 9 * u]));
    shopChip(c, 5 * u, 5 * u, W * 0.7);
    column(c, { x: 7 * u, y: ph + 9 * u, w: W - 14 * u, h: H - ph - 14 * u }, { align: "left" });
    badge(c, W - 18 * u, ph - 1 * u, 15.5 * u, c.o.badge, { rot: 0.1 });
  } else {
    const pw = W * (orient === "wide" ? 0.44 : 0.46);
    const px = W - pw;
    photo(c, { x: px, y: 0, w: pw, h: H }, () => roundedRect(ctx, px, 0, pw, H, [10 * u, 0, 0, 10 * u]));
    shopChip(c, 5 * u, 5 * u, px - 8 * u);
    column(c, { x: 6 * u, y: 16 * u, w: px - 6 * u - 12 * u, h: H - 21 * u }, { align: "left" });
    badge(c, px, orient === "wide" ? H * 0.3 : H * 0.28, orient === "wide" ? 14 * u : 12.5 * u, c.o.badge, { rot: 0.1 });
  }
};

// Photo fills the whole banner under a dark gradient; text sits on top in white.
LAYOUT.full = (c) => {
  const { ctx, W, H, u, orient } = c;
  background(c);
  photo(c, { x: 0, y: 0, w: W, h: H }, () => ctx.rect(0, 0, W, H));
  const g = orient === "wide" ? ctx.createLinearGradient(0, 0, W * 0.78, 0) : ctx.createLinearGradient(0, H * 0.2, 0, H * 0.92);
  g.addColorStop(0, orient === "wide" ? "rgba(8,8,12,0.9)" : "rgba(8,8,12,0)");
  g.addColorStop(orient === "wide" ? 0.62 : 0.62, orient === "wide" ? "rgba(8,8,12,0.55)" : "rgba(8,8,12,0.78)");
  g.addColorStop(1, orient === "wide" ? "rgba(8,8,12,0)" : "rgba(8,8,12,0.94)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const top = ctx.createLinearGradient(0, 0, 0, 22 * u);
  top.addColorStop(0, "rgba(8,8,12,0.45)");
  top.addColorStop(1, "rgba(8,8,12,0)");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, 22 * u);
  shopChip(c, 5 * u, 5 * u, W * 0.7);
  const r = orient === "tall" ? { x: 7 * u, y: H * 0.5, w: W - 14 * u, h: H * 0.5 - 5 * u } : orient === "square" ? { x: 7 * u, y: H * 0.42, w: W - 14 * u, h: H * 0.58 - 4 * u } : { x: 6 * u, y: 17 * u, w: W * 0.5, h: H - 22 * u };
  column(c, r, { align: "left", color: "#ffffff" });
  badge(c, W - (orient === "wide" ? 17 : 16) * u, orient === "tall" ? 21 * u : 19 * u, orient === "tall" ? 14.5 * u : 13 * u, c.o.badge, { rot: -0.08 });
};

// A big round photo with a ring; the badge sits on its edge.
LAYOUT.circle = (c) => {
  const { ctx, W, H, u, orient, p } = c;
  background(c, 0.9);
  decor(c, 0.08, 12);
  let cx, cy, R, r;
  if (orient === "tall") {
    R = W * 0.355;
    cx = W / 2;
    cy = H * 0.27;
    r = { x: 7 * u, y: cy + R + 9 * u, w: W - 14 * u, h: H - (cy + R + 9 * u) - 5 * u };
  } else if (orient === "square") {
    R = H * 0.18;
    cx = W / 2;
    cy = H * 0.275;
    r = { x: 7 * u, y: cy + R + 4 * u, w: W - 14 * u, h: H - (cy + R + 4 * u) - 3.5 * u };
  } else {
    R = H * 0.34;
    cx = W - R - 11 * u;
    cy = H / 2 + 3 * u;
    r = { x: 6 * u, y: 17 * u, w: cx - R - 12 * u - 6 * u, h: H - 22 * u };
  }
  ctx.save();
  ctx.fillStyle = withAlpha(p.accent, 0.28);
  ctx.beginPath();
  ctx.arc(cx, cy, R + 3.2 * u, 0, TAU);
  ctx.fill();
  ctx.restore();
  photo(c, { x: cx - R, y: cy - R, w: R * 2, h: R * 2 }, () => {
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
  });
  ctx.save();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.1 * u;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.stroke();
  ctx.restore();
  shopChip(c, 5 * u, 5 * u, W * 0.7);
  column(c, r, { align: orient === "wide" ? "left" : "center" });
  const br = orient === "tall" ? 14 * u : orient === "square" ? 11.5 * u : 13 * u;
  badge(c, cx + R * 0.74, cy + R * 0.74, br, c.o.badge, { rot: 0.1 });
};

// Photo with a slanted edge, colour block for the text.
LAYOUT.split = (c) => {
  const { ctx, W, H, u, orient } = c;
  background(c);
  decor(c, 0.07, 10);
  if (orient === "tall") {
    const ph = H * 0.46;
    const s = 11 * u;
    photo(c, { x: 0, y: 0, w: W, h: ph + s }, () => polygon(ctx, [[0, 0], [W, 0], [W, ph], [0, ph + s]]));
    ctx.save();
    ctx.strokeStyle = c.p.accent;
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    ctx.moveTo(0, ph + s + 0.7 * u);
    ctx.lineTo(W, ph + 0.7 * u);
    ctx.stroke();
    ctx.restore();
    shopChip(c, 5 * u, 5 * u, W * 0.7);
    column(c, { x: 7 * u, y: ph + s + 7 * u, w: W - 14 * u, h: H - ph - s - 12 * u }, { align: "left" });
    badge(c, W - 17 * u, ph - 2 * u, 14.5 * u, c.o.badge, { rot: -0.1 });
  } else {
    const pw = W * (orient === "wide" ? 0.47 : 0.5);
    const s = 9 * u;
    const px = W - pw;
    photo(c, { x: px - s, y: 0, w: pw + s, h: H }, () => polygon(ctx, [[px + s, 0], [W, 0], [W, H], [px, H]]));
    ctx.save();
    ctx.strokeStyle = c.p.accent;
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    ctx.moveTo(px + s - 0.7 * u, 0);
    ctx.lineTo(px - 0.7 * u, H);
    ctx.stroke();
    ctx.restore();
    shopChip(c, 5 * u, 5 * u, px - 8 * u);
    column(c, { x: 6 * u, y: 16 * u, w: px - 6 * u - (orient === "wide" ? 9 : 14) * u, h: H - 21 * u }, { align: "left" });
    badge(c, px + s * 0.5, H * 0.7, orient === "wide" ? 12.5 * u : 11 * u, c.o.badge, { rot: 0.1 });
  }
};

// A giant offer sticker is the hero; the photo is a small round inset.
LAYOUT.badge = (c) => {
  const { ctx, W, H, u, orient } = c;
  background(c, 0.9);
  decor(c, 0.08, 12);
  const text = c.o.badge && c.o.badge.trim() ? c.o.badge : "SPECIAL OFFER";
  let bx, by, BR, r, align;
  if (orient === "tall") {
    BR = W * 0.43;
    bx = W / 2;
    by = H * 0.3;
    r = { x: 7 * u, y: by + BR + 6 * u, w: W - 14 * u, h: H - (by + BR + 6 * u) - 5 * u };
    align = "center";
  } else if (orient === "square") {
    BR = H * 0.24;
    bx = BR + 6 * u;
    by = H * 0.5 + 4 * u;
    r = { x: bx + BR + 5 * u, y: 16 * u, w: W - (bx + BR + 5 * u) - 6 * u, h: H - 21 * u };
    align = "left";
  } else {
    BR = H * 0.36;
    bx = BR + 12 * u;
    by = H * 0.52;
    r = { x: bx + BR + 9 * u, y: 16 * u, w: W - (bx + BR + 9 * u) - 6 * u, h: H - 21 * u };
    align = "left";
  }
  badge(c, bx, by, BR, text, { rot: 0.05 });
  const pr = BR * 0.36;
  const pcx = bx + BR * 0.74;
  const pcy = by - BR * 0.74;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.3)";
  ctx.shadowBlur = 2.4 * u;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(pcx, pcy, pr + 1.1 * u, 0, TAU);
  ctx.fill();
  ctx.restore();
  photo(c, { x: pcx - pr, y: pcy - pr, w: pr * 2, h: pr * 2 }, () => {
    ctx.beginPath();
    ctx.arc(pcx, pcy, pr, 0, TAU);
  });
  shopChip(c, 5 * u, 5 * u, W * 0.7);
  column(c, r, { align });
};

// A tilted photo in a white frame, with confetti.
LAYOUT.frame = (c) => {
  const { ctx, W, H, u, orient, p } = c;
  background(c, 0.9);
  decor(c, 0.06, 8);
  const r = rng(11);
  ctx.save();
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = [p.accent, "#ffffff", shade(p.bg1, 0.3), p.bg2][i % 4];
    ctx.globalAlpha = 0.35 + r() * 0.35;
    ctx.save();
    ctx.translate(r() * W, r() * H);
    ctx.rotate(r() * TAU);
    const s = (1 + r() * 2.2) * u;
    if (i % 3 === 0) {
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.7, 0, TAU);
      ctx.fill();
    } else ctx.fillRect(-s, -s / 2, s * 2, s);
    ctx.restore();
  }
  ctx.restore();
  let fw, fh, fx, fy, col, align;
  if (orient === "tall") {
    fw = W * 0.8;
    fh = W * 0.66;
    fx = W / 2;
    fy = H * 0.275;
    col = { x: 7 * u, y: fy + fh / 2 + 9 * u, w: W - 14 * u, h: H - (fy + fh / 2 + 9 * u) - 5 * u };
    align = "center";
  } else if (orient === "square") {
    fw = W * 0.4;
    fh = H * 0.58;
    fx = 5 * u + fw / 2 + 2 * u;
    fy = H * 0.52;
    col = { x: fx + fw / 2 + 6 * u, y: 16 * u, w: W - (fx + fw / 2 + 6 * u) - 6 * u, h: H - 21 * u };
    align = "left";
  } else {
    fw = W * 0.3;
    fh = H * 0.66;
    fx = 8 * u + fw / 2;
    fy = H * 0.54;
    col = { x: fx + fw / 2 + 9 * u, y: 16 * u, w: W - (fx + fw / 2 + 9 * u) - 6 * u, h: H - 21 * u };
    align = "left";
  }
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(-0.045);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 3.4 * u;
  ctx.shadowOffsetY = 1.2 * u;
  ctx.fillStyle = "#ffffff";
  roundedRect(ctx, -fw / 2, -fh / 2, fw, fh, 1.8 * u);
  ctx.fill();
  ctx.restore();
  const pad = 2.2 * u;
  photo(c, { x: -fw / 2 + pad, y: -fh / 2 + pad, w: fw - pad * 2, h: fh - pad * 2 - 2.5 * u }, () => roundedRect(ctx, -fw / 2 + pad, -fh / 2 + pad, fw - pad * 2, fh - pad * 2 - 2.5 * u, 1 * u));
  ctx.restore();
  shopChip(c, 5 * u, 5 * u, W * 0.7);
  column(c, col, { align });
  const ang = -0.045;
  const bxp = fx + Math.cos(ang) * (fw / 2 - 2 * u) - Math.sin(ang) * (fh / 2 - 2 * u);
  const byp = fy + Math.sin(ang) * (fw / 2 - 2 * u) + Math.cos(ang) * (fh / 2 - 2 * u);
  const fr = orient === "tall" ? 14 * u : 11.5 * u;
  badge(c, orient === "tall" ? Math.min(bxp, W - fr - 3 * u) : fx - fw / 2 + 2 * u, orient === "tall" ? byp : fy + fh / 2 - 5 * u, fr, c.o.badge, { rot: 0.12 });
};

// A coupon: photo on top, offer in the middle, a perforated strip with the code.
LAYOUT.ticket = (c) => {
  const { ctx, W, H, u, orient, p } = c;
  background(c, 0.9);
  decor(c, 0.07, 12);
  const cw = orient === "wide" ? W * 0.44 : W - 12 * u;
  const cx = (W - cw) / 2;
  const cy = orient === "tall" ? 16 * u : 14 * u;
  const ch = H - cy - (orient === "tall" ? 6 * u : 5 * u);
  const perf = cy + ch * (orient === "tall" ? 0.77 : 0.8);
  const notch = 3.6 * u;
  const notchL = ctx.getImageData(Math.max(0, Math.floor(cx - 1.5 * u)), Math.floor(perf), 1, 1).data;
  const notchR = ctx.getImageData(Math.min(W - 1, Math.floor(cx + cw + 1.5 * u)), Math.floor(perf), 1, 1).data;
  // card with the two perforation notches cut out
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.3)";
  ctx.shadowBlur = 3 * u;
  ctx.shadowOffsetY = 1 * u;
  ctx.fillStyle = "#ffffff";
  roundedRect(ctx, cx, cy, cw, ch, 4 * u);
  ctx.fill();
  ctx.restore();
  const photoH = ch * (orient === "tall" ? 0.33 : orient === "square" ? 0.3 : 0.34);
  photo(c, { x: cx, y: cy, w: cw, h: photoH }, () => roundedRect(ctx, cx, cy, cw, photoH, [4 * u, 4 * u, 0, 0]));
  shopChip(c, cx + 3 * u, cy + 3 * u, cw - 6 * u);
  // text on white: dark ink, accent button
  const ink = "#1c1917";
  const top = cy + photoH + 4 * u;
  const body = { x: cx + 5 * u, y: top, w: cw - 10 * u, h: perf - top - 3 * u };
  const meta = { ...c.o, qrUrl: null, showBrand: false, code: null };
  const sub = { ...c, o: meta };
  column(sub, body, { align: "left", color: ink, headMaxU: orient === "tall" ? 8.2 : 6.6, footer: false, meta: true });
  // perforation
  ctx.save();
  ctx.fillStyle = `rgb(${notchL[0]},${notchL[1]},${notchL[2]})`;
  ctx.beginPath();
  ctx.arc(cx, perf, notch, 0, TAU);
  ctx.fill();
  ctx.fillStyle = `rgb(${notchR[0]},${notchR[1]},${notchR[2]})`;
  ctx.beginPath();
  ctx.arc(cx + cw, perf, notch, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "#cbd5d1";
  ctx.lineWidth = 0.4 * u;
  ctx.setLineDash([1.4 * u, 1.2 * u]);
  ctx.beginPath();
  ctx.moveTo(cx + notch + 1.5 * u, perf);
  ctx.lineTo(cx + cw - notch - 1.5 * u, perf);
  ctx.stroke();
  ctx.restore();
  // strip below: code + QR
  const sy = perf + 2.5 * u;
  const sh = cy + ch - sy - 2.5 * u;
  const qrOn = Boolean(c.o.qrUrl) && sh > 17 * u;
  const qs = Math.min(sh - 2.6 * u, 15 * u);
  if (c.o.code) {
    const blockH = 11 * u;
    const by0 = sy + Math.max(0, (sh - blockH) / 2);
    ctx.textAlign = "left";
    ctx.fillStyle = "#78716c";
    c.font(1.9, 700);
    ctx.fillText("SHOW THIS CODE AT THE COUNTER", cx + 5 * u, by0 + 2.6 * u);
    ctx.fillStyle = ink;
    c.font(Math.min(6.6, (cw - 10 * u - (qrOn ? qs + 4 * u : 0)) / (Math.max(c.o.code.length, 6) * 0.6 * u)), 800);
    ctx.fillText(c.o.code, cx + 5 * u, by0 + 2.6 * u + 7.6 * u);
  }
  if (qrOn) {
    drawQr(c, c.o.qrUrl, cx + cw - 5 * u - qs, sy + (sh - qs) / 2, qs);
  }
  if (c.o.showBrand) {
    ctx.textAlign = "center";
    ctx.fillStyle = withAlpha(p.text, 0.7);
    c.font(1.8, 600);
    ctx.fillText(`Made with ${BRAND.name}`, W / 2, H - 1.6 * u);
  }
  const tbr = orient === "tall" ? 12.5 * u : 10.5 * u;
  badge(c, cx + cw - tbr - 2.5 * u, cy + tbr + 2.5 * u, tbr, c.o.badge, { rot: 0.1 });
};

// No photo needed: big words on colour.
LAYOUT.type = (c) => {
  const { ctx, W, H, u, orient } = c;
  background(c, 1.1);
  decor(c, 0.14, 16);
  ctx.save();
  ctx.fillStyle = withAlpha("#ffffff", 0.07);
  ctx.beginPath();
  ctx.arc(W * 0.92, H * 0.1, Math.min(W, H) * 0.42, 0, TAU);
  ctx.fill();
  ctx.restore();
  shopChip(c, 5 * u, 5 * u, W * 0.7);
  const r =
    orient === "wide"
      ? { x: 8 * u, y: 18 * u, w: W * 0.62, h: H - 24 * u }
      : orient === "square"
        ? { x: 8 * u, y: 31 * u, w: W - 16 * u, h: H - 36 * u }
        : { x: 8 * u, y: 20 * u, w: W - 16 * u, h: H - 26 * u };
  column(c, r, { align: orient === "wide" ? "left" : "center", headMaxU: orient === "tall" ? 12.5 : orient === "square" ? 10 : 11, maxLines: orient === "tall" ? 8 : 5 });
  badge(c, orient === "wide" ? W - 20 * u : W - 17 * u, orient === "wide" ? H * 0.46 : 20 * u, orient === "wide" ? 17 * u : orient === "square" ? 11 * u : 13.5 * u, c.o.badge, { rot: 0.1 });
};

export const LAYOUT_IDS = Object.keys(LAYOUT);

/**
 * Draw the banner onto `canvas` (resized to the chosen size).
 * @param {HTMLCanvasElement} canvas
 * @param {object} o  { size, layout, category, palette, photo, photoPos, brighten, logo, shopName, headline, badge, cta,
 *                      validTill (text), code, qrUrl, showBrand }
 */
export function drawBanner(canvas, o) {
  const c = makeCtx(canvas, o);
  c.seed = Math.max(1, LAYOUT_IDS.indexOf(o.layout) + 1);
  (LAYOUT[o.layout] || LAYOUT.hero)(c);
  return canvas;
}
