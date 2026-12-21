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
import { artFor, drawPrims, INDIAN_DESIGNS } from "@/lib/indianArt";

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

/** Shadows ignore the canvas transform, so shrink them by hand when drawing a small version. */
function scaleShadows(ctx, k) {
  const proto = Object.getPrototypeOf(ctx);
  for (const name of ["shadowBlur", "shadowOffsetX", "shadowOffsetY"]) {
    const d = Object.getOwnPropertyDescriptor(proto, name);
    if (!d || !d.set || !d.get) continue;
    Object.defineProperty(ctx, name, {
      configurable: true,
      get() {
        return d.get.call(this) / k;
      },
      set(v) {
        d.set.call(this, v * k);
      },
    });
  }
}

function makeCtx(canvas, o) {
  const size = SIZES[o.size] || SIZES.story;
  // `scale` < 1 draws a small version (thumbnails) without changing the design's proportions.
  const k = o.scale > 0 && o.scale < 1 ? o.scale : 1;
  canvas.width = Math.max(1, Math.round(size.w * k));
  canvas.height = Math.max(1, Math.round(size.h * k));
  const ctx = canvas.getContext("2d");
  if (k !== 1) {
    ctx.scale(k, k);
    scaleShadows(ctx, k);
  }
  const W = size.w;
  const H = size.h;
  const u = Math.min(W, H) / 100; // 1u = 1% of the shorter side
  const orient = W > H * 1.2 ? "wide" : H > W * 1.2 ? "tall" : "square";
  const cat = categoryById(o.category);
  // the frosted layout needs a dark backdrop, so light looks switch to the glass look there
  const look = LOOKS[o.layout === "glass" && !["neon", "glass"].includes(o.look) ? "glass" : o.look] || LOOKS.classic;
  const c = { ctx, W, H, u, orient, o, p: look.adapt ? look.adapt(o.palette) : o.palette, look, cat, seed: 7 };
  c.font = (sizeU, weight = 700) => {
    ctx.font = `${weight} ${Math.round(sizeU * u)}px ${FONT_STACK}`;
  };
  c.hfont = (sizeU) => {
    ctx.font = `${look.headWeight || 800} ${Math.round(sizeU * u)}px ${look.head || FONT_STACK}`;
  };
  return c;
}

function background(c, angle = 0.8) {
  if (c.look.bg) return c.look.bg(c, angle);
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
  if (c.look.decor === false) return;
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

/** The offer sticker ("20% OFF"). Its shape comes from the look; r is the radius in px. */
function badge(c, cx, cy, r, text, { rot = 0 } = {}) {
  const { ctx, u, p, look } = c;
  if (!text || !text.trim()) return;
  const kind = look.badge || "burst";
  if (kind === "tag") r *= 0.86; // the label is wider than a round sticker
  const bf = look.badgeFont || FONT_STACK;
  const ink = kind === "neon" ? p.accent : kind === "tag" ? p.accentText : p.accentText;
  const DARK = "#15110d";

  ctx.save();
  if (kind === "neon") {
    ctx.fillStyle = "rgba(0,0,0,0.8)";
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.92, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = Math.max(3, r * 0.07);
    ctx.shadowColor = p.accent;
    ctx.shadowBlur = r * 0.35;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.92, 0, TAU);
      ctx.stroke();
    }
  } else if (kind === "gloss") {
    ctx.shadowColor = "rgba(0,0,0,0.38)";
    ctx.shadowBlur = 2.8 * u;
    ctx.shadowOffsetY = 1.4 * u;
    const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.08, cx, cy, r);
    g.addColorStop(0, shade(p.accent, 0.55));
    g.addColorStop(0.45, p.accent);
    g.addColorStop(1, shade(p.accent, -0.42));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.95, 0, TAU);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = r * 0.04;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.86, 0, TAU);
    ctx.stroke();
    const hl = ctx.createLinearGradient(cx, cy - r, cx, cy - r * 0.1);
    hl.addColorStop(0, "rgba(255,255,255,0.65)");
    hl.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = hl;
    ctx.beginPath();
    ctx.ellipse(cx, cy - r * 0.5, r * 0.62, r * 0.36, 0, 0, TAU);
    ctx.fill();
  } else if (kind === "tag") {
    // a tilted label with a hard shadow, like a sticker
    const w = r * 2.05;
    const h = r * 1.75;
    ctx.translate(cx, cy);
    ctx.rotate(rot - 0.1);
    ctx.fillStyle = DARK;
    roundedRect(ctx, -w / 2 + r * 0.09, -h / 2 + r * 0.09, w, h, r * 0.22);
    ctx.fill();
    ctx.fillStyle = p.accent;
    roundedRect(ctx, -w / 2, -h / 2, w, h, r * 0.22);
    ctx.fill();
    ctx.strokeStyle = DARK;
    ctx.lineWidth = Math.max(3, r * 0.05);
    ctx.stroke();
    ctx.translate(-cx, -cy);
  } else {
    ctx.shadowColor = "rgba(0,0,0,0.30)";
    ctx.shadowBlur = 2.2 * u;
    ctx.shadowOffsetY = 0.9 * u;
    ctx.fillStyle = p.accent;
    ctx.beginPath();
    if (kind === "scallop") {
      const n = 12;
      ctx.arc(cx, cy, r * 0.82, 0, TAU);
      for (let i = 0; i < n; i++) {
        const a = (TAU * i) / n + rot;
        ctx.moveTo(cx + Math.cos(a) * r * 0.78 + r * 0.24, cy + Math.sin(a) * r * 0.78);
        ctx.arc(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78, r * 0.24, 0, TAU);
      }
    } else if (kind === "seal") {
      const n = 28;
      for (let i = 0; i < n * 2; i++) {
        const a = (Math.PI * i) / n - Math.PI / 2 + rot;
        const rr = i % 2 ? r * 0.94 : r;
        ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.closePath();
    } else if (kind === "ring") {
      ctx.arc(cx, cy, r * 0.95, 0, TAU);
    } else {
      const n = 16;
      for (let i = 0; i < n * 2; i++) {
        const a = (Math.PI * i) / n - Math.PI / 2 + rot;
        const rr = i % 2 ? r * 0.88 : r;
        ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.closePath();
    }
    ctx.fill();
  }
  ctx.restore();

  if (kind !== "neon" && kind !== "tag" && kind !== "gloss") {
    ctx.save();
    ctx.strokeStyle = withAlpha(p.accentText, kind === "seal" || kind === "ring" ? 0.65 : 0.4);
    ctx.lineWidth = Math.max(2, r * (kind === "seal" ? 0.03 : 0.025));
    if (kind !== "ring") ctx.setLineDash(kind === "seal" ? [] : [r * 0.07, r * 0.06]);
    ctx.beginPath();
    ctx.arc(cx, cy, r * (kind === "seal" ? 0.83 : 0.78), 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(cx, cy);
  if (kind === "tag") ctx.rotate(rot - 0.1);
  ctx.translate(-cx, -cy);
  ctx.fillStyle = ink;
  if (kind === "neon") {
    ctx.shadowColor = p.accent;
    ctx.shadowBlur = r * 0.18;
  } else if (kind === "gloss") {
    ctx.shadowColor = "rgba(0,0,0,0.3)";
    ctx.shadowOffsetY = r * 0.03;
    ctx.shadowBlur = r * 0.05;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const maxW = r * (kind === "tag" ? 1.7 : 1.42);
  const fit = (str, startPx, weight = 800) => {
    let px = startPx;
    ctx.font = `${weight} ${px}px ${bf}`;
    while (ctx.measureText(str).width > maxW && px > 8) {
      px -= 1;
      ctx.font = `${weight} ${px}px ${bf}`;
    }
    return px;
  };
  const k = look.badgeSizeK || 1;
  const s = splitBadge(text);
  if (s.big) {
    const bigPx = fit(s.big, r * 0.62 * k);
    const smallPx = Math.min(r * 0.22 * k, bigPx * 0.45);
    const blocks = [];
    if (s.pre) blocks.push({ t: s.pre, px: fit(s.pre, smallPx), gap: 0.1 });
    blocks.push({ t: s.big, px: bigPx, big: true });
    if (s.post) blocks.push({ t: s.post, px: fit(s.post, smallPx * 1.15), gap: 0.1 });
    const total = blocks.reduce((a, b) => a + b.px * (b.big ? 0.78 : 0.95) + (b.gap || 0) * r, 0);
    let y = cy - total / 2;
    for (const b of blocks) {
      y += (b.gap || 0) * r;
      const h = b.px * (b.big ? 0.78 : 0.95);
      ctx.font = `800 ${b.px}px ${bf}`;
      ctx.fillText(b.t, cx, y + h * (b.big ? 0.96 : 0.86));
      y += h;
    }
  } else {
    const lines = s.lines;
    const px = Math.min(...lines.map((l) => fit(l, ((r * 0.36) / (lines.length > 2 ? 1.1 : 1)) * k)));
    const lh = px * 1.12;
    let y = cy - (lines.length * lh) / 2;
    ctx.font = `800 ${px}px ${bf}`;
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
  const look = c.look;
  const headline = look.upper ? (o.headline || "").trim().toUpperCase() : (o.headline || "").trim();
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
  const lk = look.lineK || 1.14;
  const maxU = (headMaxU || (c.orient === "tall" ? 9.6 : 8.2)) * (look.sizeK || 1);
  const lines = maxLines || (c.orient === "tall" ? 8 : 5);
  let size = maxU;
  let hl = [];
  for (;;) {
    c.hfont(size);
    hl = wrap(ctx, headline, r.w);
    if ((hl.length <= lines && hl.length * size * lk * u <= pl.avail) || size <= 3.3) break;
    size -= 0.3;
  }
  const headH = hl.length * size * lk * u;

  const midH = headH + (cta ? gap + ctaH : 0) + (validH ? gap * 0.5 + validH : 0) + (codeH ? gap * 0.7 + codeH : 0);
  let y = r.y + Math.max(0, (r.h - pl.bottom - midH) / 2);

  ctx.textAlign = L ? "left" : "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = text;
  c.hfont(size);
  const onDark = luminance(text) > 0.55;
  for (const l of hl) {
    const ly = y + size * u * (look.head ? 0.86 : 0.9);
    ctx.save();
    if (look.headFx === "glow" && onDark) {
      ctx.shadowColor = p.accent;
      ctx.shadowBlur = 1.8 * u;
    } else if (look.headFx === "hard" && !onDark) {
      ctx.fillStyle = withAlpha(p.accent, 0.9);
      ctx.fillText(l, x0 + 0.45 * u, ly + 0.45 * u);
      ctx.fillStyle = text;
    } else if (look.headFx === "extrude" || look.headFx === "gold") {
      const gold = look.headFx === "gold";
      const depth = 1.0 * u;
      const steps = 9;
      ctx.fillStyle = gold ? "#5c3a00" : onDark ? shade(p.bg2, -0.55) : shade(text, 0.5);
      for (let k = steps; k >= 1; k--) ctx.fillText(l, x0 + ((depth * k) / steps) * 0.8, ly + (depth * k) / steps);
      if (gold) {
        const gg = ctx.createLinearGradient(0, ly - size * u * 0.8, 0, ly + size * u * 0.1);
        gg.addColorStop(0, "#fff6c8");
        gg.addColorStop(0.45, "#f3c94a");
        gg.addColorStop(0.55, "#c8921a");
        gg.addColorStop(1, "#f0c040");
        ctx.fillStyle = gg;
      } else ctx.fillStyle = text;
    } else if (look.headFx === "soft") {
      ctx.shadowColor = onDark ? "rgba(0,0,0,0.35)" : "rgba(255,255,255,0.55)";
      ctx.shadowOffsetY = 0.5 * u;
      ctx.shadowBlur = 0.8 * u;
    }
    ctx.fillText(l, x0, ly);
    ctx.restore();
    y += size * lk * u;
  }

  if (cta) {
    y += gap;
    c.font(3.2, 800);
    const label = `${cta}  →`;
    const w = ctx.measureText(label).width + 8 * u;
    const bx = L ? x0 : x0 - w / 2;
    const cs = look.cta || "pill";
    ctx.save();
    let ctaInk = accent ? p.accentText : p.bg2;
    if (cs === "outline") {
      ctx.strokeStyle = text;
      ctx.lineWidth = 0.4 * u;
      roundedRect(ctx, bx, y, w, ctaH, ctaH / 2);
      ctx.stroke();
      ctaInk = text;
    } else if (cs === "gloss") {
      const rr = ctaH / 2;
      ctx.fillStyle = shade(p.accent, -0.45);
      roundedRect(ctx, bx, y + 0.9 * u, w, ctaH, rr);
      ctx.fill();
      const bg = ctx.createLinearGradient(0, y, 0, y + ctaH);
      bg.addColorStop(0, shade(p.accent, 0.4));
      bg.addColorStop(1, p.accent);
      ctx.fillStyle = bg;
      roundedRect(ctx, bx, y, w, ctaH, rr);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      roundedRect(ctx, bx + 1.2 * u, y + 0.6 * u, w - 2.4 * u, ctaH * 0.38, rr * 0.6);
      ctx.fill();
    } else if (cs === "pop") {
      ctx.fillStyle = "#15110d";
      roundedRect(ctx, bx + 0.6 * u, y + 0.6 * u, w, ctaH, 1.2 * u);
      ctx.fill();
      ctx.fillStyle = p.accent;
      roundedRect(ctx, bx, y, w, ctaH, 1.2 * u);
      ctx.fill();
      ctx.strokeStyle = "#15110d";
      ctx.lineWidth = 0.4 * u;
      ctx.stroke();
    } else {
      ctx.shadowColor = cs === "glow" ? p.accent : "rgba(0,0,0,0.22)";
      ctx.shadowBlur = (cs === "glow" ? 3 : 1.8) * u;
      ctx.shadowOffsetY = cs === "glow" ? 0 : 0.7 * u;
      ctx.fillStyle = accent ? p.accent : text;
      roundedRect(ctx, bx, y, w, ctaH, cs === "rect" ? 1.2 * u : ctaH / 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = ctaInk;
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

// ───────────────────────── looks ─────────────────────────
// A "look" is the style of a banner, separate from its layout: background art,
// sticker shape, headline font and button. Any layout can wear any look.

const F_BEBAS = `"RBBebas", "Arial Narrow", Impact, ${FONT_STACK}`;
const F_PLAYFAIR = `"RBPlayfair", Georgia, ${FONT_STACK}`;
const F_POPPINS = `"RBPoppins", ${FONT_STACK}`;
const INK = "#15110d";

function sparkle(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.quadraticCurveTo(x, y, x + s, y);
  ctx.quadraticCurveTo(x, y, x, y + s);
  ctx.quadraticCurveTo(x, y, x - s, y);
  ctx.quadraticCurveTo(x, y, x, y - s);
  ctx.fill();
}

function fillGradient(c, a, b, angle = 0.8) {
  const { ctx, W, H } = c;
  const dx = Math.cos(angle) * 0.5;
  const dy = Math.sin(angle) * 0.5;
  const g = ctx.createLinearGradient(W * (0.5 - dx), H * (0.5 - dy), W * (0.5 + dx), H * (0.5 + dy));
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function glow(c, x, y, rad, color, alpha) {
  const { ctx, W, H } = c;
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, withAlpha(color, alpha));
  g.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/** Force a palette dark (neon, glass) or light (pastel, minimal) so text always reads. */
const toDark = (p) => {
  if (luminance(p.bg1) < 0.2 && luminance(p.text) > 0.7) return p;
  const accent = luminance(p.accent) < 0.12 ? "#ffd23f" : p.accent;
  return { ...p, bg1: shade(p.accent, -0.72), bg2: shade(p.accent, -0.9), text: "#ffffff", accent, accentText: luminance(accent) > 0.5 ? "#1c1917" : "#ffffff" };
};
const toLight = (p) => {
  if (luminance(p.bg1) > 0.6 && luminance(p.text) < 0.25) return p;
  return { ...p, bg1: shade(p.accent, 0.9), bg2: shade(p.accent, 0.74), text: "#1c1917", accentText: luminance(p.accent) > 0.55 ? "#1c1917" : "#ffffff" };
};

function bgBold(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 0.9);
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = "#ffffff";
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.5);
  const diag = Math.hypot(W, H);
  for (let x = -diag; x < diag; x += 14 * u) ctx.fillRect(x, -diag, 7 * u, diag * 2);
  ctx.restore();
  ctx.fillStyle = withAlpha(p.accent, 0.2);
  polygon(ctx, [[W, H * 0.58], [W, H], [W * 0.38, H]]);
  ctx.fill();
  ctx.fillStyle = withAlpha("#000000", 0.12);
  polygon(ctx, [[0, 0], [W * 0.34, 0], [0, H * 0.16]]);
  ctx.fill();
}

function bgElegant(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.0);
  glow(c, W * 0.25, H * 0.12, Math.max(W, H) * 0.7, "#ffffff", 0.22);
  const r = rng(5);
  ctx.fillStyle = withAlpha(p.accent, 0.55);
  for (let i = 0; i < 16; i++) sparkle(ctx, r() * W, r() * H, (0.8 + r() * 1.9) * u);
}

function afterElegant(c) {
  const { ctx, W, H, u, p } = c;
  ctx.save();
  ctx.strokeStyle = withAlpha(p.accent, 0.9);
  ctx.lineWidth = 0.35 * u;
  ctx.strokeRect(2.2 * u, 2.2 * u, W - 4.4 * u, H - 4.4 * u);
  ctx.strokeStyle = withAlpha(p.accent, 0.45);
  ctx.strokeRect(3.3 * u, 3.3 * u, W - 6.6 * u, H - 6.6 * u);
  ctx.fillStyle = p.accent;
  for (const [x, y] of [[2.2, 2.2], [W / u - 2.2, 2.2], [2.2, H / u - 2.2], [W / u - 2.2, H / u - 2.2]]) sparkle(ctx, x * u, y * u, 1.6 * u);
  ctx.restore();
}

function bgNeon(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.1);
  const m = Math.max(W, H);
  glow(c, W * 0.92, H * 0.06, m * 0.62, p.accent, 0.42);
  glow(c, W * 0.04, H * 0.96, m * 0.5, shade(p.accent, 0.25), 0.26);
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = Math.max(1, 0.15 * u);
  for (let x = 0; x < W; x += 8 * u) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += 8 * u) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();
}

function bgPastel(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 0.9);
  const blob = (x, y, r, col, a) => {
    ctx.fillStyle = withAlpha(col, a);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  };
  const m = Math.min(W, H);
  blob(W * 0.08, H * 0.1, m * 0.42, "#ffffff", 0.45);
  blob(W * 0.96, H * 0.58, m * 0.34, p.accent, 0.12);
  blob(W * 0.3, H * 1.0, m * 0.38, "#ffffff", 0.38);
  blob(W * 0.85, H * 0.02, m * 0.2, p.accent, 0.1);
  const r = rng(9);
  for (let i = 0; i < 14; i++) blob(r() * W, r() * H, (0.5 + r() * 1.1) * u, "#ffffff", 0.75);
}

function bgPop(c) {
  const { ctx, W, H, u, p } = c;
  ctx.fillStyle = p.bg1;
  ctx.fillRect(0, 0, W, H);
  const step = 4.4 * u;
  const reach = Math.hypot(W, H) * 0.75;
  ctx.fillStyle = p.bg2;
  for (let y = 0; y < H + step; y += step) {
    for (let x = ((y / step) % 2) * (step / 2); x < W + step; x += step) {
      const d = Math.hypot(W - x, y);
      const rad = 1.7 * u * Math.max(0, 1 - d / reach);
      if (rad < 0.2 * u) continue;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, TAU);
      ctx.fill();
    }
  }
}

function afterPop(c) {
  const { ctx, W, H, u } = c;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2 * u;
  ctx.strokeRect(0.6 * u, 0.6 * u, W - 1.2 * u, H - 1.2 * u);
  ctx.restore();
}

function bgMinimal(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.2);
  ctx.save();
  ctx.strokeStyle = withAlpha(p.accent, 0.22);
  ctx.lineWidth = 0.8 * u;
  const m = Math.min(W, H);
  for (const k of [0.42, 0.3]) {
    ctx.beginPath();
    ctx.arc(W * 0.96, H * 0.08, m * k, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = p.accent;
  ctx.fillRect(0, H - 1.8 * u, W, 1.8 * u);
}

function bgSun(c) {
  const { ctx, W, H, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.5);
  const cx = W * 0.5;
  const cy = c.orient === "tall" ? H * 0.3 : H * 0.45;
  const n = 28;
  const R = Math.hypot(W, H);
  ctx.fillStyle = withAlpha("#ffffff", 0.16);
  for (let i = 0; i < n; i += 2) {
    const a0 = (TAU * i) / n;
    const a1 = (TAU * (i + 1)) / n;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
    ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
    ctx.closePath();
    ctx.fill();
  }
  const v = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.2, cx, cy, R * 0.75);
  v.addColorStop(0, withAlpha(p.bg2, 0));
  v.addColorStop(1, withAlpha(shade(p.bg2, -0.4), 0.55));
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

function bgGlass(c) {
  const { ctx, W, H, p, o } = c;
  fillGradient(c, p.bg1, p.bg2, 1.0);
  glow(c, W * 0.85, H * 0.1, Math.max(W, H) * 0.6, p.accent, 0.32);
  glow(c, W * 0.1, H * 0.9, Math.max(W, H) * 0.5, shade(p.accent, -0.2), 0.22);
  const img = o.photo;
  if (!img) return;
  // blurred copy of the photo: shrink it, then stretch it back up
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const tiny = document.createElement("canvas");
  const k = 28 / Math.max(iw, ih);
  tiny.width = Math.max(4, Math.round(iw * k));
  tiny.height = Math.max(4, Math.round(ih * k));
  tiny.getContext("2d").drawImage(img, 0, 0, tiny.width, tiny.height);
  const s = Math.max(W / tiny.width, H / tiny.height);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.globalAlpha = 0.75;
  ctx.drawImage(tiny, (W - tiny.width * s) / 2, (H - tiny.height * s) / 2, tiny.width * s, tiny.height * s);
  ctx.restore();
  ctx.fillStyle = withAlpha(p.bg1, 0.8);
  ctx.fillRect(0, 0, W, H);
  glow(c, W * 0.85, H * 0.1, Math.max(W, H) * 0.55, p.accent, 0.2);
}

function bgAurora(c) {
  const { ctx, W, H, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.0);
  const m = Math.max(W, H);
  glow(c, W * 0.15, H * 0.12, m * 0.6, p.accent, 0.5);
  glow(c, W * 0.95, H * 0.42, m * 0.55, shade(p.accent, 0.45), 0.34);
  glow(c, W * 0.2, H * 0.85, m * 0.6, shade(p.accent, -0.25), 0.4);
  glow(c, W * 0.9, H * 1.0, m * 0.45, shade(p.bg1, 0.5), 0.3);
}

function bgMemphis(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 0.9);
  const r = rng(21);
  const colours = [p.accent, "#ffffff", INK, shade(p.bg2, -0.2)];
  ctx.save();
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 0.6 * u;
  ctx.lineJoin = "round";
  for (let i = 0; i < 24; i++) {
    const x = r() * W;
    const y = r() * H;
    const s = (1.6 + r() * 2.6) * u;
    const col = colours[i % colours.length];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(r() * TAU);
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    const kind = i % 5;
    if (kind === 0) {
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, TAU);
      ctx.fill();
    } else if (kind === 1) {
      polygon(ctx, [[0, -s], [s, s], [-s, s]]);
      ctx.fill();
    } else if (kind === 2) {
      ctx.beginPath();
      for (let k = 0; k <= 12; k++) ctx.lineTo(-s * 1.6 + (k * s * 3.2) / 12, Math.sin(k * 1.3) * s * 0.5);
      ctx.stroke();
    } else if (kind === 3) {
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.lineTo(s, 0);
      ctx.moveTo(0, -s);
      ctx.lineTo(0, s);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function bgDeco(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.3);
  ctx.save();
  ctx.strokeStyle = withAlpha(p.accent, 0.34);
  ctx.lineWidth = 0.28 * u;
  const fan = (cx, cy, from, to, rings, step) => {
    for (let k = 1; k <= rings; k++) {
      ctx.beginPath();
      ctx.arc(cx, cy, k * step, from, to);
      ctx.stroke();
    }
  };
  fan(W / 2, H, Math.PI, TAU, 14, 4.4 * u);
  fan(0, 0, 0, Math.PI / 2, 9, 4.4 * u);
  fan(W, 0, Math.PI / 2, Math.PI, 9, 4.4 * u);
  ctx.beginPath();
  for (let k = -6; k <= 6; k++) {
    ctx.moveTo(W / 2, H);
    ctx.lineTo(W / 2 + k * W * 0.16, H - 62 * u);
  }
  ctx.stroke();
  ctx.restore();
}

function bgWaves(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.1);
  const bands = [
    [0.18, 0.14, "#ffffff", 0.35],
    [0.36, 0.1, p.accent, 0.1],
    [0.58, 0.12, "#ffffff", 0.3],
    [0.8, 0.09, p.accent, 0.12],
  ];
  bands.forEach(([y0, amp, col, a], i) => {
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += W / 40) ctx.lineTo(x, H * y0 + Math.sin((x / W) * TAU * (1.2 + i * 0.3) + i * 1.7) * amp * H * 0.3);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = withAlpha(col, a);
    ctx.fill();
  });
}

function bgSynth(c) {
  const { ctx, W, H, u, p } = c;
  const hy = H * (c.orient === "tall" ? 0.48 : c.orient === "square" ? 0.7 : 0.66);
  const sky = ctx.createLinearGradient(0, 0, 0, hy);
  sky.addColorStop(0, p.bg1);
  sky.addColorStop(0.7, shade(p.bg1, 0.12));
  sky.addColorStop(1, withAlpha(shade(p.accent, 0.1), 0.9));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, hy);
  const floor = ctx.createLinearGradient(0, hy, 0, H);
  floor.addColorStop(0, shade(p.bg2, 0.08));
  floor.addColorStop(1, p.bg2);
  ctx.fillStyle = floor;
  ctx.fillRect(0, hy, W, H - hy);
  // sun, with bars cut out of its lower half
  const sr = Math.min(W, H) * (c.orient === "tall" ? 0.28 : 0.17);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, hy);
  ctx.clip();
  const sg = ctx.createLinearGradient(0, hy - sr * 2, 0, hy);
  sg.addColorStop(0, "#ffe66d");
  sg.addColorStop(1, p.accent);
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(W / 2, hy, sr, 0, TAU);
  ctx.fill();
  ctx.fillStyle = shade(p.bg1, 0.1);
  for (let k = 0; k < 6; k++) ctx.fillRect(W / 2 - sr, hy - sr * 0.62 + k * sr * 0.1 + k * k * sr * 0.012, sr * 2, sr * (0.02 + k * 0.012));
  ctx.restore();
  // grid floor
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, hy, W, H - hy);
  ctx.clip();
  ctx.strokeStyle = withAlpha(p.accent, 0.4);
  ctx.lineWidth = 0.28 * u;
  for (let k = -14; k <= 14; k++) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + k * 1.2 * u, hy);
    ctx.lineTo(W / 2 + k * W * 0.2, H);
    ctx.stroke();
  }
  let y = hy;
  let gap = 1.4 * u;
  while (y < H) {
    y += gap;
    gap *= 1.28;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();
}

function speckle(c, n, col, alpha, seed) {
  const { ctx, W, H, u } = c;
  const r = rng(seed);
  ctx.save();
  ctx.fillStyle = col;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < n; i++) ctx.fillRect(r() * W, r() * H, (0.15 + r() * 0.3) * u, (0.15 + r() * 0.3) * u);
  ctx.restore();
}

function star5(ctx, x, y, R) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    const rr = i % 2 ? R * 0.42 : R;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function bgEditorial(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.4);
  const m = Math.min(W, H);
  ctx.fillStyle = withAlpha(p.accent, 0.14);
  ctx.beginPath();
  ctx.arc(W * 0.96, H * 0.97, m * 0.34, 0, TAU);
  ctx.fill();
  ctx.fillStyle = p.text;
  ctx.fillRect(4 * u, 2.4 * u, W - 8 * u, 0.35 * u);
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.arc(W - 4.8 * u, 2.6 * u, 1.1 * u, 0, TAU);
  ctx.fill();
}

function bgZen(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.2);
  speckle(c, 320, p.text, 0.07, 3);
  const m = Math.min(W, H);
  const cx = W * 0.8;
  const cy = c.orient === "wide" ? H * 0.5 : H * 0.2;
  ctx.save();
  ctx.lineCap = "round";
  for (let k = 0; k < 5; k++) {
    ctx.strokeStyle = withAlpha(p.accent, 0.1 + k * 0.03);
    ctx.lineWidth = (3.2 - k * 0.5) * u;
    ctx.beginPath();
    ctx.arc(cx, cy, m * (0.2 + k * 0.004), 0.4 + k * 0.05, TAU - 0.25 - k * 0.08);
    ctx.stroke();
  }
  ctx.restore();
}

function arch(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + w / 2);
  ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
}

function bgSoft(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.0);
  const wide = c.orient === "wide";
  const aw = (wide ? 0.13 : 0.26) * W;
  const specs = [
    [W * (wide ? 0.58 : 0.5), H * 0.56, aw, H * 0.6, p.accent, 0.1],
    [W * (wide ? 0.72 : 0.72), H * 0.4, aw * 0.9, H * 0.7, shade(p.accent, 0.3), 0.14],
    [W * (wide ? 0.84 : 0.05), H * 0.66, aw * 0.8, H * 0.5, p.bg2, 0.8],
  ];
  for (const [x, y, w, h, col, a] of specs) {
    ctx.fillStyle = withAlpha(col, a);
    arch(ctx, x, y, w, h);
  }
  const r = rng(13);
  ctx.fillStyle = withAlpha(p.accent, 0.55);
  for (let i = 0; i < 9; i++) sparkle(ctx, r() * W, r() * H, (0.8 + r() * 1.3) * u);
}

function bgY2K(c) {
  const { ctx, W, H, u, p } = c;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, p.bg1);
  g.addColorStop(0.5, shade(p.accent, 0.62));
  g.addColorStop(1, p.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const r = rng(17);
  for (let i = 0; i < 9; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = (2.4 + r() * 5.5) * u;
    const b = ctx.createRadialGradient(x - rad * 0.35, y - rad * 0.35, rad * 0.05, x, y, rad);
    b.addColorStop(0, "rgba(255,255,255,0.85)");
    b.addColorStop(0.35, withAlpha(shade(p.accent, 0.5), 0.28));
    b.addColorStop(1, "rgba(255,255,255,0.12)");
    ctx.fillStyle = b;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  for (let i = 0; i < 8; i++) sparkle(ctx, r() * W, r() * H, (1.6 + r() * 3) * u);
}

function hazard(c, y, h) {
  const { ctx, W, u } = c;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  ctx.fillStyle = "#ffd60a";
  ctx.fillRect(0, y, W, h);
  ctx.fillStyle = "#111111";
  for (let x = -h * 2; x < W + h * 2; x += h * 2.2) {
    polygon(ctx, [[x, y + h], [x + h, y], [x + h * 2, y], [x + h, y + h]]);
    ctx.fill();
  }
  ctx.restore();
}

function bgStreet(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.1);
  speckle(c, 700, "#ffffff", 0.07, 8);
  glow(c, W * 0.1, H * 0.9, Math.max(W, H) * 0.55, p.accent, 0.2);
  hazard(c, 0, 1.8 * u);
  hazard(c, H - 1.8 * u, 1.8 * u);
}

function bgVintage(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.3);
  speckle(c, 260, p.text, 0.06, 4);
  const cx = W / 2;
  const cy = c.orient === "tall" ? H * 0.3 : H * 0.45;
  const R = Math.hypot(W, H);
  ctx.fillStyle = withAlpha(p.accent, 0.07);
  for (let i = 0; i < 32; i += 2) {
    const a0 = (TAU * i) / 32;
    const a1 = (TAU * (i + 1)) / 32;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
    ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = p.accent;
  for (let x = 8 * u; x < W - 6 * u; x += 6 * u) star5(ctx, x, 3.6 * u, 1.05 * u);
}

function afterVintage(c) {
  const { ctx, W, H, u, p } = c;
  ctx.save();
  ctx.strokeStyle = p.text;
  ctx.lineWidth = 0.7 * u;
  ctx.strokeRect(1.4 * u, 1.4 * u, W - 2.8 * u, H - 2.8 * u);
  ctx.lineWidth = 0.22 * u;
  ctx.strokeRect(2.4 * u, 2.4 * u, W - 4.8 * u, H - 4.8 * u);
  ctx.restore();
}

function bgBauhaus(c) {
  const { ctx, W, H, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.2);
  const m = Math.min(W, H);
  ctx.fillStyle = withAlpha(p.accent, 0.2);
  ctx.beginPath();
  ctx.arc(W, H * 0.12, m * 0.3, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.fill();
  ctx.fillStyle = withAlpha(p.text, 0.07);
  ctx.fillRect(0, H * 0.62, m * 0.22, H * 0.38);
  ctx.fillStyle = withAlpha(shade(p.accent, -0.2), 0.18);
  ctx.beginPath();
  ctx.moveTo(W, H);
  ctx.arc(W, H, m * 0.34, Math.PI, (Math.PI * 3) / 2);
  ctx.closePath();
  ctx.fill();
}

// ───────────────────────── 3D look: shapes ─────────────────────────

/** A soft shadow on the floor under an object (an ellipse that fades out). */
function floorShadow(ctx, x, y, rx, ry, alpha = 0.4) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(0,0,0,${alpha})`);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function sphere3d(ctx, x, y, r, col) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.28)";
  ctx.shadowBlur = r * 0.5;
  ctx.shadowOffsetY = r * 0.25;
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r);
  g.addColorStop(0, shade(col, 0.6));
  g.addColorStop(0.5, col);
  g.addColorStop(1, shade(col, -0.45));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function ring3d(ctx, x, y, r, col) {
  const t = r * 0.34;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.3)";
  ctx.shadowBlur = r * 0.45;
  ctx.shadowOffsetY = r * 0.22;
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, shade(col, 0.55));
  g.addColorStop(0.5, col);
  g.addColorStop(1, shade(col, -0.5));
  ctx.strokeStyle = g;
  ctx.lineWidth = t;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = t * 0.22;
  ctx.beginPath();
  ctx.arc(x, y, r + t * 0.22, Math.PI * 1.05, Math.PI * 1.6);
  ctx.stroke();
  ctx.restore();
}

/** An isometric cube whose top corner is at (x, y) and whose edge is e long. */
function cube3d(ctx, x, y, e, col) {
  const w = 0.866 * e;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = e * 0.4;
  ctx.shadowOffsetY = e * 0.2;
  ctx.fillStyle = shade(col, -0.25);
  polygon(ctx, [[x - w, y + e * 0.5], [x, y + e], [x, y + e * 2], [x - w, y + e * 1.5]]);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = shade(col, -0.5);
  polygon(ctx, [[x + w, y + e * 0.5], [x, y + e], [x, y + e * 2], [x + w, y + e * 1.5]]);
  ctx.fill();
  ctx.fillStyle = shade(col, 0.35);
  polygon(ctx, [[x, y], [x + w, y + e * 0.5], [x, y + e], [x - w, y + e * 0.5]]);
  ctx.fill();
}

const D3_SHAPES = {
  tall: [["s", 0.07, 0.43, 3.4, 1], ["r", 0.09, 0.19, 3.8, 1], ["s", 0.95, 0.4, 2.6, 0], ["c", 0.05, 0.3, 2.2, 2], ["r", 0.93, 0.5, 2.8, 2]],
  square: [["s", 0.95, 0.08, 3.4, 0], ["r", 0.58, 0.08, 3.2, 1], ["c", 0.03, 0.88, 2.6, 2], ["s", 0.04, 0.14, 2.8, 1]],
  wide: [["s", 0.95, 0.1, 3.8, 0], ["r", 0.56, 0.09, 3.2, 1], ["c", 0.03, 0.9, 2.6, 2], ["s", 0.03, 0.14, 2.8, 1]],
};

function bgD3(c) {
  const { ctx, W, H, u, p, look } = c;
  fillGradient(c, p.bg1, p.bg2, 1.2);
  glow(c, W * (c.orient === "tall" ? 0.5 : 0.3), H * (c.orient === "tall" ? 0.27 : 0.5), Math.max(W, H) * 0.55, "#ffffff", look.metal ? 0.12 : 0.22);
  const cols = [p.accent, shade(p.bg1, 0.5), "#ffffff"];
  for (const [kind, fx, fy, sz, ci] of D3_SHAPES[c.orient]) {
    const x = fx * W;
    const y = fy * H;
    const col = cols[ci];
    if (kind === "s") sphere3d(ctx, x, y, sz * u, col);
    else if (kind === "r") ring3d(ctx, x, y, sz * u, col);
    else cube3d(ctx, x, y - sz * u, sz * u, col);
  }
}


// ───────────────────────── more looks ─────────────────────────

const F_MONO = `ui-monospace, "SF Mono", "Courier New", ${FONT_STACK}`;

const toKraft = (p) => ({
  ...p,
  bg1: "#e6cba0",
  bg2: "#d2ab76",
  text: "#2b1a0b",
  accent: luminance(p.accent) > 0.6 ? shade(p.accent, -0.4) : p.accent,
  accentText: luminance(p.accent) > 0.6 ? "#ffffff" : luminance(p.accent) > 0.5 ? "#1c1917" : "#ffffff",
});
const toChalk = (p) => {
  const accent = luminance(p.accent) < 0.35 ? "#ffd23f" : p.accent;
  return { ...p, bg1: "#2f3d38", bg2: "#1c2622", text: "#f5f1e6", accent, accentText: "#1c1917" };
};

function bgBlueprint(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.1);
  ctx.save();
  const step = 4 * u;
  const n = Math.ceil(Math.max(W, H) / step);
  for (let i = 0; i <= n; i++) {
    const major = i % 5 === 0;
    ctx.strokeStyle = withAlpha("#ffffff", major ? 0.16 : 0.065);
    ctx.lineWidth = (major ? 0.22 : 0.14) * u;
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, H);
    ctx.moveTo(0, i * step);
    ctx.lineTo(W, i * step);
    ctx.stroke();
  }
  ctx.strokeStyle = withAlpha(p.accent, 0.85);
  ctx.lineWidth = 0.5 * u;
  const m = 3 * u;
  const l = 5 * u;
  for (const [x, y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(x, y + sy * l);
    ctx.lineTo(x, y);
    ctx.lineTo(x + sx * l, y);
    ctx.stroke();
  }
  ctx.restore();
}

function bgHalftone(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 0.9);
  const step = 3.4 * u;
  const dmax = Math.hypot(W, H) * 0.8;
  const field = (cx, cy, col, alpha) => {
    ctx.fillStyle = withAlpha(col, alpha);
    ctx.beginPath();
    let row = 0;
    for (let y = 0; y <= H + step; y += step * 0.866, row++) {
      for (let x = (row % 2) * (step / 2); x <= W + step; x += step) {
        const d = Math.hypot(x - cx, y - cy) / dmax;
        const r = step * 0.54 * Math.max(0, 1 - d * 1.3);
        if (r < 0.3 * u) continue;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, TAU);
      }
    }
    ctx.fill();
  };
  field(W * 1.02, -H * 0.02, p.accent, 0.34);
  field(-W * 0.02, H * 1.02, "#000000", 0.14);
}

function bgKraft(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.0);
  speckle(c, 900, "#5a3a1a", 0.13, 5);
  speckle(c, 500, "#fff4dc", 0.22, 6);
  const r = rng(41);
  ctx.save();
  ctx.strokeStyle = "rgba(90,58,26,0.07)";
  ctx.lineWidth = 0.14 * u;
  for (let i = 0; i < 160; i++) {
    const x = r() * W;
    const y = r() * H;
    const a = r() * TAU;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * 3 * u, y + Math.sin(a) * 3 * u);
    ctx.stroke();
  }
  ctx.setLineDash([1.7 * u, 1.2 * u]);
  ctx.strokeStyle = withAlpha(p.text, 0.45);
  ctx.lineWidth = 0.5 * u;
  roundedRect(ctx, 3 * u, 3 * u, W - 6 * u, H - 6 * u, 2.5 * u);
  ctx.stroke();
  ctx.restore();
}

function bgChalk(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.0);
  const r = rng(77);
  for (let i = 0; i < 12; i++) glow(c, r() * W, r() * H, (18 + r() * 26) * u, "#ffffff", 0.035);
  speckle(c, 500, "#ffffff", 0.07, 9);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [inset, a] of [[3.6, 0.5], [4.4, 0.28]]) {
    ctx.strokeStyle = withAlpha("#ffffff", a);
    ctx.lineWidth = 0.5 * u;
    const x0 = inset * u;
    const y0 = inset * u;
    const x1 = W - inset * u;
    const y1 = H - inset * u;
    const j = () => (r() - 0.5) * 0.5 * u;
    ctx.beginPath();
    ctx.moveTo(x0 + j(), y0 + j());
    const seg = 2.4 * u;
    for (let x = x0; x < x1; x += seg) ctx.lineTo(x + j(), y0 + j());
    for (let y = y0; y < y1; y += seg) ctx.lineTo(x1 + j(), y + j());
    for (let x = x1; x > x0; x -= seg) ctx.lineTo(x + j(), y1 + j());
    for (let y = y1; y > y0; y -= seg) ctx.lineTo(x0 + j(), y + j());
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function bgBokeh(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.0);
  const r = rng(c.seed * 3 + 5);
  const cols = [p.accent, shade(p.accent, 0.4), "#ffffff", shade(p.accent, -0.2)];
  ctx.save();
  for (let i = 0; i < 30; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = (3 + r() * 10) * u;
    const col = cols[i % cols.length];
    const g = ctx.createRadialGradient(x, y, rad * 0.2, x, y, rad);
    g.addColorStop(0, withAlpha(col, 0.05));
    g.addColorStop(0.8, withAlpha(col, 0.16 + r() * 0.12));
    g.addColorStop(1, withAlpha(col, 0.28));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = withAlpha(col, 0.28);
    ctx.lineWidth = 0.22 * u;
    ctx.stroke();
  }
  ctx.restore();
}

function bgStripes(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.0);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.5);
  const L = Math.hypot(W, H);
  // faint wide bands over the whole canvas
  ctx.fillStyle = withAlpha("#ffffff", 0.07);
  for (let k = -12; k < 12; k += 2) ctx.fillRect(-L, k * 9 * u, L * 2, 9 * u);
  // the 70s racing stripes, near the top and again near the bottom
  const trio = [p.accent, "#ffffff", shade(p.accent, -0.25)];
  for (const base of [-H * 0.43, H * 0.47]) {
    trio.forEach((col, i) => {
      ctx.fillStyle = withAlpha(col, 0.85);
      ctx.fillRect(-L, base + i * 3.4 * u, L * 2, 2.4 * u);
    });
  }
  ctx.restore();
}

function bgTopo(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.0);
  const m = Math.min(W, H);
  ctx.save();
  ctx.strokeStyle = withAlpha(p.text, 0.09);
  ctx.lineWidth = 0.35 * u;
  const hills = [[W * 0.85, H * 0.18, 1], [W * 0.1, H * 0.82, 0.8]];
  hills.forEach(([cx, cy, k], hi) => {
    for (let ring = 1; ring <= 15; ring++) {
      const rad = ring * m * 0.062 * k;
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * TAU;
        const w = 1 + 0.07 * Math.sin(3 * a + ring * 0.35 + hi) + 0.045 * Math.sin(5 * a + ring * 0.6) + 0.025 * Math.sin(9 * a - ring);
        const x = cx + Math.cos(a) * rad * w;
        const y = cy + Math.sin(a) * rad * w * 0.88;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
  });
  ctx.restore();
}

function bgBrutal(c) {
  const { ctx, W, H, u, p } = c;
  ctx.fillStyle = p.bg1;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = withAlpha(INK, 0.17);
  ctx.beginPath();
  for (let y = 2 * u; y < H; y += 4 * u) for (let x = 2 * u; x < W; x += 4 * u) {
    ctx.moveTo(x + 0.32 * u, y);
    ctx.arc(x, y, 0.32 * u, 0, TAU);
  }
  ctx.fill();
  const m = Math.min(W, H);
  const cx = W * 0.92;
  const cy = H * 0.07;
  const R = m * 0.17;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx + 1.6 * u, cy + 1.6 * u, R, 0, TAU);
  ctx.fill();
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.7 * u;
  ctx.stroke();
  ctx.lineWidth = 1.3 * u;
  ctx.strokeRect(0, 0, W, H);
}

function bgParty(c) {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, p.bg1, p.bg2, 1.0);
  const r = rng(c.seed * 7 + 3);
  ctx.save();
  ctx.lineCap = "round";
  for (const [x0, dir] of [[0, 1], [W, -1]]) {
    ctx.strokeStyle = withAlpha(p.accent, 0.5);
    ctx.lineWidth = 0.9 * u;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.bezierCurveTo(x0 + dir * W * 0.3, H * 0.1, x0 + dir * W * 0.05, H * 0.2, x0 + dir * W * 0.32, H * 0.3);
    ctx.stroke();
  }
  const cols = ["#ff4d6d", "#ffd23f", "#4cc9f0", "#7ae582", "#ffffff", p.accent];
  for (let i = 0; i < 72; i++) {
    const x = r() * W;
    const y = r() * H;
    const sz = (1 + r() * 1.6) * u;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(r() * TAU);
    ctx.fillStyle = withAlpha(cols[i % cols.length], 0.55 + r() * 0.3);
    ctx.strokeStyle = ctx.fillStyle;
    const k = i % 4;
    if (k === 0) {
      ctx.beginPath();
      ctx.arc(0, 0, sz * 0.7, 0, TAU);
      ctx.fill();
    } else if (k === 1) ctx.fillRect(-sz, -sz / 2, sz * 2, sz);
    else if (k === 2) {
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz, sz * 0.8);
      ctx.lineTo(-sz, sz * 0.8);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.lineWidth = 0.55 * u;
      ctx.beginPath();
      ctx.moveTo(-sz * 1.3, 0);
      ctx.quadraticCurveTo(-sz * 0.6, -sz, 0, 0);
      ctx.quadraticCurveTo(sz * 0.6, sz, sz * 1.3, 0);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

const LOOKS = {
  classic: {},
  bold: { label: "Bold", head: F_BEBAS, headWeight: 400, upper: true, lineK: 1.0, sizeK: 1.32, headFx: "soft", cta: "rect", badge: "burst", badgeFont: F_BEBAS, badgeSizeK: 1.12, bg: bgBold, decor: false },
  elegant: { label: "Elegant", confetti: false, head: F_PLAYFAIR, headWeight: 700, lineK: 1.16, sizeK: 0.92, cta: "outline", badge: "seal", bg: bgElegant, after: afterElegant, decor: false },
  neon: { label: "Neon", head: F_POPPINS, headWeight: 800, lineK: 1.14, sizeK: 0.9, headFx: "glow", cta: "glow", badge: "neon", adapt: toDark, bg: bgNeon, decor: false },
  pastel: { label: "Pastel", head: F_POPPINS, headWeight: 800, lineK: 1.14, sizeK: 0.9, cta: "pill", badge: "scallop", adapt: toLight, bg: bgPastel },
  pop: { label: "Pop", head: F_POPPINS, headWeight: 800, lineK: 1.1, sizeK: 0.9, headFx: "hard", cta: "pop", badge: "tag", bg: bgPop, after: afterPop, decor: false },
  minimal: { label: "Minimal", head: F_PLAYFAIR, headWeight: 600, lineK: 1.14, sizeK: 0.92, cta: "rect", badge: "ring", adapt: toLight, bg: bgMinimal, decor: false },
  glass: { label: "Glass", head: F_POPPINS, headWeight: 800, lineK: 1.14, sizeK: 0.9, headFx: "soft", cta: "pill", badge: "seal", adapt: toDark, bg: bgGlass, decor: false },
  sun: { label: "Sunburst", head: F_BEBAS, headWeight: 400, upper: true, lineK: 1.0, sizeK: 1.32, headFx: "soft", cta: "rect", badge: "burst", badgeFont: F_BEBAS, badgeSizeK: 1.12, bg: bgSun, decor: false },
  aurora: { label: "Aurora", head: F_POPPINS, headWeight: 800, lineK: 1.14, sizeK: 0.9, headFx: "soft", cta: "pill", badge: "seal", adapt: toDark, bg: bgAurora, decor: false },
  memphis: { label: "Memphis", head: F_POPPINS, headWeight: 800, lineK: 1.1, sizeK: 0.9, headFx: "soft", cta: "pop", badge: "burst", bg: bgMemphis, decor: false },
  deco: { label: "Art deco", head: F_PLAYFAIR, headWeight: 700, upper: true, lineK: 1.18, sizeK: 0.74, cta: "outline", badge: "seal", adapt: toDark, bg: bgDeco, after: afterElegant, confetti: false, decor: false },
  waves: { label: "Waves", head: F_POPPINS, headWeight: 800, lineK: 1.14, sizeK: 0.9, cta: "pill", badge: "scallop", bg: bgWaves, decor: false },
  synth: { label: "Retro night", head: F_POPPINS, headWeight: 800, lineK: 1.14, sizeK: 0.9, headFx: "glow", cta: "glow", badge: "seal", adapt: toDark, bg: bgSynth, decor: false },
  d3: { label: "3D", head: F_POPPINS, headWeight: 800, lineK: 1.14, sizeK: 0.88, headFx: "extrude", cta: "gloss", badge: "gloss", bg: bgD3, confetti: false, decor: false },
  gold3d: { label: "3D gold", metal: true, head: F_POPPINS, headWeight: 800, lineK: 1.14, sizeK: 0.88, headFx: "gold", cta: "gloss", badge: "gloss", bg: bgD3, confetti: false, decor: false },
  editorial: { label: "Editorial", head: FONT_STACK, headWeight: 800, lineK: 1.0, sizeK: 1.06, cta: "rect", badge: "ring", adapt: toLight, bg: bgEditorial, confetti: false, decor: false },
  zen: { label: "Zen", head: F_PLAYFAIR, headWeight: 500, lineK: 1.2, sizeK: 0.88, cta: "outline", badge: "ring", adapt: toLight, bg: bgZen, confetti: false, decor: false },
  soft: { label: "Soft studio", head: F_POPPINS, headWeight: 800, lineK: 1.14, sizeK: 0.88, cta: "pill", badge: "scallop", adapt: toLight, bg: bgSoft, decor: false },
  y2k: { label: "Y2K", head: F_POPPINS, headWeight: 800, lineK: 1.1, sizeK: 0.9, headFx: "hard", cta: "glow", badge: "burst", bg: bgY2K, decor: false },
  street: { label: "Street", head: F_BEBAS, headWeight: 400, upper: true, lineK: 1.0, sizeK: 1.3, headFx: "soft", cta: "rect", badge: "tag", adapt: toDark, bg: bgStreet, confetti: false, decor: false },
  vintage: { label: "Vintage poster", head: F_PLAYFAIR, headWeight: 700, upper: true, lineK: 1.2, sizeK: 0.74, cta: "rect", badge: "seal", adapt: toLight, bg: bgVintage, after: afterVintage, confetti: false, decor: false },
  bauhaus: { label: "Bauhaus", head: F_POPPINS, headWeight: 800, lineK: 1.1, sizeK: 0.9, cta: "rect", badge: "seal", bg: bgBauhaus, confetti: false, decor: false },
  blueprint: { label: "Blueprint", head: F_MONO, headWeight: 700, upper: true, lineK: 1.14, sizeK: 0.74, cta: "outline", badge: "ring", adapt: toDark, bg: bgBlueprint, confetti: false, decor: false },
  halftone: { label: "Comic", head: F_POPPINS, headWeight: 800, upper: true, lineK: 1.06, sizeK: 0.8, headFx: "hard", cta: "pop", badge: "burst", bg: bgHalftone, decor: false },
  kraft: { label: "Kraft paper", head: F_PLAYFAIR, headWeight: 800, lineK: 1.14, sizeK: 0.92, cta: "rect", badge: "scallop", adapt: toKraft, bg: bgKraft, confetti: false, decor: false },
  chalk: { label: "Chalkboard", head: F_POPPINS, headWeight: 700, lineK: 1.16, sizeK: 0.86, cta: "outline", badge: "ring", adapt: toChalk, bg: bgChalk, confetti: false, decor: false },
  bokeh: { label: "Bokeh lights", head: F_POPPINS, headWeight: 800, lineK: 1.14, sizeK: 0.9, headFx: "soft", cta: "pill", badge: "seal", adapt: toDark, bg: bgBokeh, decor: false },
  stripes: { label: "Retro stripes", head: F_BEBAS, headWeight: 400, upper: true, lineK: 1.0, sizeK: 1.3, cta: "rect", badge: "tag", bg: bgStripes, confetti: false, decor: false },
  topo: { label: "Topo map", head: FONT_STACK, headWeight: 800, lineK: 1.06, sizeK: 0.98, cta: "rect", badge: "ring", adapt: toLight, bg: bgTopo, confetti: false, decor: false },
  brutal: { label: "Boxed (neo-brutal)", head: F_POPPINS, headWeight: 800, lineK: 1.08, sizeK: 0.88, cta: "pop", badge: "burst", adapt: toLight, bg: bgBrutal, confetti: false, decor: false },
  party: { label: "Party", head: F_POPPINS, headWeight: 800, lineK: 1.12, sizeK: 0.9, headFx: "soft", cta: "pill", badge: "burst", adapt: toDark, bg: bgParty, confetti: false, decor: false },
};

// The Indian designs: one look each. The art is drawn as shapes (lib/indianArt.js), under the content and as a frame over it.
for (const d of INDIAN_DESIGNS) {
  const serif = d.head === "serif";
  LOOKS[`in-${d.id}`] = {
    label: "Indian",
    head: serif ? F_PLAYFAIR : F_POPPINS,
    headWeight: serif ? 700 : 800,
    lineK: serif ? 1.16 : 1.12,
    sizeK: serif ? 0.9 : 0.9,
    cta: "pill",
    badge: serif ? "seal" : "scallop",
    confetti: false,
    decor: false,
    bg(c) {
      fillGradient(c, c.p.bg1, c.p.bg2, 1.0);
      drawPrims(c.ctx, artFor(d.id, c.W, c.H).bg);
    },
    after(c) {
      drawPrims(c.ctx, artFor(d.id, c.W, c.H).fg);
    },
  };
}

export const LOOK_IDS = Object.keys(LOOKS);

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
    column(c, { x: 6 * u, y: 16 * u, w: px - 6 * u - (orient === "wide" ? 17 : 14) * u, h: H - 21 * u }, { align: "left" });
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
  for (let i = 0; i < (c.look.confetti === false ? 0 : 26); i++) {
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
  badge(c, orient === "tall" ? Math.min(bxp, W - fr - 3 * u) : Math.max(fx - fw / 2 + 2 * u, fr + 2 * u), orient === "tall" ? byp : fy + fh / 2 - 5 * u, fr, c.o.badge, { rot: 0.12 });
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
        : { x: 8 * u, y: c.o.badge && c.o.badge.trim() ? 34 * u : 20 * u, w: W - 16 * u, h: H - (c.o.badge && c.o.badge.trim() ? 40 : 26) * u };
  column(c, r, { align: orient === "wide" ? "left" : "center", headMaxU: orient === "tall" ? 12.5 : orient === "square" ? 10 : 11, maxLines: orient === "tall" ? 8 : 5 });
  badge(c, orient === "wide" ? W - 20 * u : W - 17 * u, orient === "wide" ? H * 0.46 : 20 * u, orient === "wide" ? 17 * u : orient === "square" ? 11 * u : 13.5 * u, c.o.badge, { rot: 0.1 });
};

// Frosted glass: a blurred copy of the photo behind a see-through card.
LAYOUT.glass = (c) => {
  const { ctx, W, H, u, orient } = c;
  background(c, 1);
  const card = { x: 6 * u, y: 15.5 * u, w: W - 12 * u, h: H - 15.5 * u - 6 * u };
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 4 * u;
  ctx.shadowOffsetY = 1.2 * u;
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  roundedRect(ctx, card.x, card.y, card.w, card.h, 5 * u);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 0.35 * u;
  roundedRect(ctx, card.x, card.y, card.w, card.h, 5 * u);
  ctx.stroke();
  ctx.restore();
  const pad = 3 * u;
  let ph;
  let col;
  let align = "left";
  if (orient === "tall") {
    ph = { x: card.x + pad, y: card.y + pad, w: card.w - pad * 2, h: card.h * 0.36 };
    col = { x: card.x + pad + 1.5 * u, y: ph.y + ph.h + 4 * u, w: card.w - pad * 2 - 3 * u, h: card.y + card.h - (ph.y + ph.h + 4 * u) - pad };
  } else {
    const pw = (card.w - pad * 3) * (orient === "wide" ? 0.42 : 0.44);
    ph = { x: card.x + pad, y: card.y + pad, w: pw, h: card.h - pad * 2 };
    col = { x: ph.x + pw + pad + 1.5 * u, y: card.y + pad, w: card.x + card.w - (ph.x + pw + pad + 1.5 * u) - pad - 1 * u, h: card.h - pad * 2 };
  }
  photo(c, ph, () => roundedRect(ctx, ph.x, ph.y, ph.w, ph.h, 3.4 * u));
  shopChip(c, 5 * u, 4 * u, W * 0.7);
  column(c, col, { align, color: "#ffffff" });
  const br = orient === "tall" ? 13 * u : orient === "square" ? 10.5 * u : 11.5 * u;
  badge(c, ph.x + ph.w - br * 0.55, ph.y + br * 0.7, br, c.o.badge, { rot: 0.1 });
};

// ───────────────────────── 3D layouts ─────────────────────────

/** The photo as a white-framed card, drawn with its top-left at (x, y). */
function photoCard(c, x, y, w, h, frame = 1.1) {
  const { ctx, u } = c;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 2.6 * u;
  ctx.shadowOffsetY = 1 * u;
  ctx.fillStyle = "#ffffff";
  roundedRect(ctx, x, y, w, h, 2.6 * u);
  ctx.fill();
  ctx.restore();
  const f = frame * u;
  photo(c, { x: x + f, y: y + f, w: w - f * 2, h: h - f * 2 }, () => roundedRect(ctx, x + f, y + f, w - f * 2, h - f * 2, 1.8 * u));
  // a soft diagonal shine across the picture
  ctx.save();
  roundedRect(ctx, x + f, y + f, w - f * 2, h - f * 2, 1.8 * u);
  ctx.clip();
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, "rgba(255,255,255,0.22)");
  g.addColorStop(0.38, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// The photo stands on a podium, with a floor shadow.
LAYOUT.podium = (c) => {
  const { ctx, W, H, u, orient, p } = c;
  background(c, 1.1);
  const ry = 3.4 * u;
  const ph = 7.5 * u;
  let px, py, rx, cw, col, align, br, bx;
  if (orient === "tall") {
    px = W / 2;
    py = H * 0.47;
    rx = W * 0.31;
    cw = W * 0.62;
    col = { x: 7 * u, y: py + ph + ry + 7 * u, w: W - 14 * u, h: H - (py + ph + ry + 7 * u) - 5 * u };
    align = "center";
    br = 13 * u;
  } else if (orient === "square") {
    px = W * 0.27;
    py = H * 0.76;
    rx = W * 0.2;
    cw = W * 0.34;
    col = { x: px + rx + 5 * u, y: 16 * u, w: W - (px + rx + 5 * u) - 6 * u, h: H - 21 * u };
    align = "left";
    br = 10.5 * u;
  } else {
    px = W * 0.25;
    py = H * 0.76;
    rx = W * 0.17;
    cw = W * 0.26;
    col = { x: px + rx + 9 * u, y: 16 * u, w: W - (px + rx + 9 * u) - 6 * u, h: H - 21 * u };
    align = "left";
    br = 11 * u;
  }
  const ch = py - 18 * u - 1.5 * u;
  bx = Math.min(px + cw / 2 - (orient === "tall" ? 1 * u : 0.4 * br), W - br - 3 * u);
  const base = luminance(p.bg1) < 0.25 ? shade(p.accent, -0.3) : shade(p.bg1, 0.3);
  floorShadow(ctx, px, py + ph + ry * 0.9, rx * 1.4, ry * 2.6, 0.45);
  // the podium: a short cylinder
  const sideG = ctx.createLinearGradient(px - rx, 0, px + rx, 0);
  sideG.addColorStop(0, shade(base, 0.25));
  sideG.addColorStop(0.45, base);
  sideG.addColorStop(1, shade(base, -0.45));
  ctx.fillStyle = sideG;
  ctx.beginPath();
  ctx.moveTo(px - rx, py);
  ctx.lineTo(px - rx, py + ph);
  ctx.ellipse(px, py + ph, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(px + rx, py);
  ctx.closePath();
  ctx.fill();
  const topG = ctx.createRadialGradient(px - rx * 0.3, py - ry * 0.3, 0, px, py, rx);
  topG.addColorStop(0, shade(base, 0.55));
  topG.addColorStop(1, shade(base, 0.12));
  ctx.fillStyle = topG;
  ctx.beginPath();
  ctx.ellipse(px, py, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = withAlpha("#ffffff", 0.35);
  ctx.lineWidth = 0.3 * u;
  ctx.stroke();
  // shadow of the card on the podium top
  floorShadow(ctx, px, py + ry * 0.15, cw * 0.55, ry * 1.2, 0.4);
  photoCard(c, px - cw / 2, py - ch, cw, ch);
  shopChip(c, 5 * u, 5 * u, W * 0.7);
  column(c, col, { align });
  badge(c, bx, py - ch + 2 * u, br, c.o.badge, { rot: 0.1 });
};

// A thick photo slab floating above its shadow.
LAYOUT.slab = (c) => {
  const { ctx, W, H, u, orient, p } = c;
  background(c, 1.1);
  let cx, cy, cw, ch, col, align, br;
  if (orient === "tall") {
    cw = W * 0.74;
    ch = H * 0.285;
    cx = W / 2 - 1.5 * u;
    cy = H * 0.29;
    col = { x: 7 * u, y: cy + ch / 2 + 12 * u, w: W - 14 * u, h: H - (cy + ch / 2 + 12 * u) - 5 * u };
    align = "center";
    br = 13 * u;
  } else if (orient === "square") {
    cw = W * 0.38;
    ch = H * 0.56;
    cx = W * 0.26;
    cy = H * 0.55;
    col = { x: cx + cw / 2 + 8 * u, y: 16 * u, w: W - (cx + cw / 2 + 8 * u) - 6 * u, h: H - 21 * u };
    align = "left";
    br = 10.5 * u;
  } else {
    cw = W * 0.28;
    ch = H * 0.64;
    cx = W * 0.25;
    cy = H * 0.55;
    col = { x: cx + cw / 2 + 11 * u, y: 16 * u, w: W - (cx + cw / 2 + 11 * u) - 6 * u, h: H - 21 * u };
    align = "left";
    br = 11 * u;
  }
  floorShadow(ctx, cx + 2 * u, cy + ch / 2 + 7 * u, cw * 0.55, 3.6 * u, 0.5);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.05);
  const steps = 16;
  const dx = 1.5 * u;
  const dy = 2.6 * u;
  const edge = shade(p.accent, -0.4);
  for (let k = steps; k >= 1; k--) {
    ctx.fillStyle = k === steps ? shade(edge, -0.25) : edge;
    roundedRect(ctx, -cw / 2 + (dx * k) / steps, -ch / 2 + (dy * k) / steps, cw, ch, 2.6 * u);
    ctx.fill();
  }
  photoCard(c, -cw / 2, -ch / 2, cw, ch, 1.3);
  ctx.restore();
  shopChip(c, 5 * u, 5 * u, W * 0.7);
  column(c, col, { align });
  badge(c, Math.min(cx + cw / 2 - (orient === "tall" ? 1 * u : 0.45 * br), W - br - 3 * u), cy - ch / 2 + 1 * u, br, c.o.badge, { rot: 0.1 });
};

// A glossy metal coin with the photo inside.
LAYOUT.coin = (c) => {
  const { ctx, W, H, u, orient, p } = c;
  background(c, 1.1);
  let cx, cy, R, col, align, br;
  if (orient === "tall") {
    R = W * 0.34;
    cx = W / 2;
    cy = H * 0.275;
    col = { x: 7 * u, y: cy + R + 13 * u, w: W - 14 * u, h: H - (cy + R + 13 * u) - 5 * u };
    align = "center";
    br = 13 * u;
  } else if (orient === "square") {
    R = H * 0.21;
    cx = W * 0.27;
    cy = H * 0.55;
    col = { x: cx + R + 9 * u, y: 16 * u, w: W - (cx + R + 9 * u) - 6 * u, h: H - 21 * u };
    align = "left";
    br = 10.5 * u;
  } else {
    R = H * 0.3;
    cx = W * 0.26;
    cy = H * 0.55;
    col = { x: cx + R + 11 * u, y: 16 * u, w: W - (cx + R + 11 * u) - 6 * u, h: H - 21 * u };
    align = "left";
    br = 11 * u;
  }
  floorShadow(ctx, cx + 1.5 * u, cy + R + 4.5 * u, R * 0.95, 3.4 * u, 0.5);
  const metal = c.look.metal ? "#d4af37" : p.accent;
  const depth = 3.2 * u;
  const steps = 14;
  for (let k = steps; k >= 1; k--) {
    ctx.fillStyle = shade(metal, k === steps ? -0.6 : -0.42);
    ctx.beginPath();
    ctx.arc(cx, cy + (depth * k) / steps, R + 1.9 * u, 0, TAU);
    ctx.fill();
  }
  const rim = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  rim.addColorStop(0, shade(metal, 0.7));
  rim.addColorStop(0.35, metal);
  rim.addColorStop(0.7, shade(metal, -0.3));
  rim.addColorStop(1, shade(metal, 0.35));
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 1.9 * u, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = withAlpha("#000000", 0.28);
  ctx.lineWidth = 0.35 * u;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 0.2 * u, 0, TAU);
  ctx.stroke();
  photo(c, { x: cx - R, y: cy - R, w: R * 2, h: R * 2 }, () => {
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
  });
  // inner shade and a glossy highlight
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.clip();
  const sh = ctx.createRadialGradient(cx, cy, R * 0.7, cx, cy, R);
  sh.addColorStop(0, "rgba(0,0,0,0)");
  sh.addColorStop(1, "rgba(0,0,0,0.28)");
  ctx.fillStyle = sh;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  const hl = ctx.createLinearGradient(cx - R, cy - R, cx + R * 0.2, cy + R * 0.2);
  hl.addColorStop(0, "rgba(255,255,255,0.38)");
  hl.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = hl;
  ctx.beginPath();
  ctx.ellipse(cx - R * 0.2, cy - R * 0.45, R * 0.85, R * 0.45, -0.55, 0, TAU);
  ctx.fill();
  ctx.restore();
  shopChip(c, 5 * u, 5 * u, W * 0.7);
  column(c, col, { align });
  badge(c, Math.min(cx + R * 0.82, W - br - 3 * u), cy - R * 0.82, br, c.o.badge, { rot: 0.1 });
};

// An isometric cube with the photo on its top face.
LAYOUT.cube = (c) => {
  const { ctx, W, H, u, orient, p } = c;
  background(c, 1.1);
  let cx, y0, e, col, align, br;
  if (orient === "tall") {
    e = W * 0.38;
    cx = W / 2;
    y0 = 18 * u;
    col = { x: 7 * u, y: y0 + e * 2 + 8 * u, w: W - 14 * u, h: H - (y0 + e * 2 + 8 * u) - 5 * u };
    align = "center";
    br = 13 * u;
  } else if (orient === "square") {
    e = H * 0.27;
    cx = W * 0.27;
    y0 = H * 0.27;
    col = { x: cx + 0.866 * e + 7 * u, y: 16 * u, w: W - (cx + 0.866 * e + 7 * u) - 6 * u, h: H - 21 * u };
    align = "left";
    br = 10.5 * u;
  } else {
    e = H * 0.29;
    cx = W * 0.25;
    y0 = H * 0.25;
    col = { x: cx + 0.866 * e + 10 * u, y: 16 * u, w: W - (cx + 0.866 * e + 10 * u) - 6 * u, h: H - 21 * u };
    align = "left";
    br = 11 * u;
  }
  floorShadow(ctx, cx, y0 + e * 2 + 2 * u, e * 1.25, e * 0.28, 0.5);
  const side = luminance(p.bg1) < 0.25 ? p.accent : shade(p.bg1, 0.2);
  cube3d(ctx, cx, y0, e, side);
  // the photo, bent onto the top face
  ctx.save();
  ctx.transform(0.866, 0.5, -0.866, 0.5, cx, y0);
  photo(c, { x: 0, y: 0, w: e, h: e }, () => ctx.rect(0, 0, e, e));
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 0.35 * u;
  polygon(ctx, [[cx, y0], [cx + 0.866 * e, y0 + e * 0.5], [cx, y0 + e], [cx - 0.866 * e, y0 + e * 0.5]]);
  ctx.stroke();
  ctx.restore();
  shopChip(c, 5 * u, 5 * u, W * 0.7);
  column(c, col, { align });
  badge(c, Math.min(cx + 0.866 * e - (orient === "tall" ? 0 : 0.5 * br), W - br - 3 * u), y0 + e * 1.6, br, c.o.badge, { rot: 0.1 });
};


// ───────────────────────── more layouts ─────────────────────────

function archPath(ctx, x, y, w, h) {
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + w / 2);
  ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

/** A box with a solid offset shadow and an ink outline (the "boxed" look). */
function hardBox(c, x, y, w, h, fill) {
  const { ctx, u } = c;
  const off = 1.7 * u;
  ctx.fillStyle = INK;
  roundedRect(ctx, x + off, y + off, w, h, 2 * u);
  ctx.fill();
  ctx.fillStyle = fill;
  roundedRect(ctx, x, y, w, h, 2 * u);
  ctx.fill();
  ctx.lineWidth = 0.7 * u;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

// The photo in an arch (a tall window); the text sits beside or under it.
LAYOUT.arch = (c) => {
  const { ctx, W, H, u, orient, p } = c;
  background(c, 1.0);
  decor(c, 0.07, 10);
  let ax, ay, aw, ah, col, align, br, bx, by;
  if (orient === "tall") {
    aw = W * 0.64;
    ah = H * 0.4;
    ax = (W - aw) / 2;
    ay = 16 * u;
    col = { x: 7 * u, y: ay + ah + 8 * u, w: W - 14 * u, h: H - (ay + ah + 8 * u) - 5 * u };
    align = "center";
    br = 13.5 * u;
    bx = ax + aw - 1 * u;
    by = ay + ah - 7 * u;
  } else {
    aw = W * (orient === "wide" ? 0.27 : 0.38);
    ah = H - 15 * u;
    ax = 7 * u;
    ay = 15 * u;
    col = { x: ax + aw + 8 * u, y: 15 * u, w: W - (ax + aw + 8 * u) - 6 * u, h: H - 20 * u };
    align = "left";
    br = 11 * u;
    bx = ax + aw - br * 0.55;
    by = ay + ah * 0.76;
  }
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  archPath(ctx, ax - 1.6 * u, ay - 1.6 * u, aw + 3.2 * u, ah + 1.6 * u);
  ctx.fill();
  photo(c, { x: ax, y: ay, w: aw, h: ah }, () => archPath(ctx, ax, ay, aw, ah));
  shopChip(c, 5 * u, 4.5 * u, W * 0.7);
  column(c, col, { align });
  badge(c, bx, by, br, c.o.badge, { rot: 0.1 });
};

// A band of photo with a scrolling offer ticker along the bottom.
LAYOUT.strip = (c) => {
  const { ctx, W, H, u, orient, p, o } = c;
  background(c, 0.9);
  decor(c, 0.06, 8);
  const tb = 9.5 * u;
  let ph, col, br, bx, by;
  if (orient === "tall") {
    ph = { x: 0, y: 16 * u, w: W, h: H * 0.36 };
    col = { x: 7 * u, y: ph.y + ph.h + 8 * u, w: W - 14 * u, h: H - tb - (ph.y + ph.h + 8 * u) - 4 * u };
    br = 14 * u;
    bx = W - 17.5 * u;
    by = ph.y + ph.h - 7 * u;
    shopChip(c, 5 * u, 4.5 * u, W * 0.7);
  } else {
    ph = { x: 0, y: 0, w: W * (orient === "wide" ? 0.4 : 0.42), h: H - tb };
    br = (orient === "wide" ? 12 : 11) * u;
    col = { x: ph.w + 7 * u, y: 16 * u, w: W - ph.w - 13 * u, h: H - tb - 16 * u - 4 * u };
    bx = ph.w - br * 1.1;
    by = br * 1.25 + 4 * u;
    shopChip(c, ph.w + 7 * u, 4.5 * u, W - ph.w - 13 * u);
  }
  photo(c, ph, () => ctx.rect(ph.x, ph.y, ph.w, ph.h));
  ctx.fillStyle = p.accent;
  if (orient === "tall") {
    ctx.fillRect(0, ph.y - 1.2 * u, W, 1.2 * u);
    ctx.fillRect(0, ph.y + ph.h, W, 1.2 * u);
  } else ctx.fillRect(ph.w, 0, 1.2 * u, H - tb);
  column(c, col, { align: "left" });
  badge(c, bx, by, br, o.badge, { rot: 0.1 });
  // the ticker
  ctx.fillStyle = p.accent;
  ctx.fillRect(0, H - tb, W, tb);
  const word = ((o.badge || "").trim() || (o.shopName || "").trim() || "SPECIAL OFFER").toUpperCase();
  c.font(4.2, 800);
  ctx.fillStyle = p.accentText;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const unit = `${word}   ★   `;
  const uw = Math.max(ctx.measureText(unit).width, 10 * u);
  for (let x = -((uw * 0.35) | 0); x < W; x += uw) ctx.fillText(unit, x, H - tb / 2 + 0.2 * u);
};

// Neo-brutalist boxes: a bordered photo and a text card, each with a hard shadow.
LAYOUT.brutal = (c) => {
  const { ctx, W, H, u, orient } = c;
  background(c);
  let pr, card, br, bx, by;
  if (orient === "tall") {
    pr = { x: 7 * u, y: 15 * u, w: W - 14 * u, h: H * 0.34 };
    card = { x: 7 * u, y: pr.y + pr.h + 8 * u, w: W - 14 * u, h: H - (pr.y + pr.h + 8 * u) - 7 * u };
    br = 14 * u;
    bx = W - 19 * u;
    by = pr.y + pr.h + 1 * u;
  } else {
    pr = { x: 6 * u, y: 15 * u, w: W * (orient === "wide" ? 0.38 : 0.4), h: H - 15 * u - 7 * u };
    card = { x: pr.x + pr.w + 7 * u, y: 15 * u, w: W - (pr.x + pr.w + 7 * u) - 6 * u, h: H - 15 * u - 7 * u };
    br = (orient === "wide" ? 11 : 10.5) * u;
    bx = pr.x + pr.w - br * 0.4;
    by = pr.y + br * 0.95;
  }
  hardBox(c, pr.x, pr.y, pr.w, pr.h, "#ffffff");
  photo(c, pr, () => roundedRect(ctx, pr.x, pr.y, pr.w, pr.h, 2 * u));
  ctx.lineWidth = 0.7 * u;
  ctx.strokeStyle = INK;
  roundedRect(ctx, pr.x, pr.y, pr.w, pr.h, 2 * u);
  ctx.stroke();
  hardBox(c, card.x, card.y, card.w, card.h, "#ffffff");
  shopChip(c, 6 * u, 4 * u, W * 0.7);
  column(c, { x: card.x + 4 * u, y: card.y + 3.5 * u, w: card.w - 8 * u, h: card.h - 7 * u }, { align: "left", color: INK });
  badge(c, bx, by, br, c.o.badge, { rot: 0.1 });
};

// Magazine cover: the photo fills the page under a big shop-name masthead.
LAYOUT.mag = (c) => {
  const { ctx, W, H, u, orient, o } = c;
  background(c);
  photo(c, { x: 0, y: 0, w: W, h: H }, () => ctx.rect(0, 0, W, H));
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "rgba(8,8,12,0.66)");
  g.addColorStop(0.28, "rgba(8,8,12,0.12)");
  g.addColorStop(0.5, "rgba(8,8,12,0.22)");
  g.addColorStop(1, "rgba(8,8,12,0.93)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const name = (o.shopName || "").trim().toUpperCase();
  const side = 7 * u;
  let mastBottom = 6 * u;
  if (name) {
    let size = orient === "wide" ? 11 : 15;
    for (;;) {
      c.hfont(size);
      if (ctx.measureText(name).width <= W - side * 2 || size <= 4) break;
      size -= 0.4;
    }
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 1.8 * u;
    const base = 6.5 * u + size * u * 0.8;
    ctx.fillText(name, W / 2, base);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 0.35 * u;
    ctx.beginPath();
    ctx.moveTo(side, 4.4 * u);
    ctx.lineTo(W - side, 4.4 * u);
    ctx.moveTo(side, base + 2.2 * u);
    ctx.lineTo(W - side, base + 2.2 * u);
    ctx.stroke();
    c.font(2.5, 700);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(`${c.cat.label.toUpperCase()}  ·  SPECIAL EDITION`, W / 2, base + 3.4 * u);
    mastBottom = base + 7 * u;
  }
  const r = orient === "tall" ? { x: 7 * u, y: H * 0.56, w: W - 14 * u, h: H * 0.44 - 5 * u } : orient === "square" ? { x: 7 * u, y: H * 0.5, w: W - 14 * u, h: H * 0.5 - 4 * u } : { x: 6 * u, y: Math.max(H * 0.36, mastBottom + 3 * u), w: W * 0.52, h: H - Math.max(H * 0.36, mastBottom + 3 * u) - 5 * u };
  column(c, r, { align: "left", color: "#ffffff" });
  const br = orient === "tall" ? 14 * u : orient === "square" ? 12 * u : 14 * u;
  badge(c, W - (orient === "tall" ? 18 : 17) * u, orient === "tall" ? H * 0.43 : orient === "square" ? H * 0.38 : H * 0.6, br, o.badge, { rot: -0.08 });
};

// The whole banner is a card, slightly tilted and taped to a coloured table.
LAYOUT.tilt = (c) => {
  const { ctx, W, H, u, p } = c;
  fillGradient(c, shade(p.accent, 0.12), shade(p.accent, -0.38), 0.9);
  const r = rng(c.seed * 5 + 1);
  ctx.save();
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 34; i++) {
    ctx.globalAlpha = 0.08 + r() * 0.1;
    ctx.beginPath();
    ctx.arc(r() * W, r() * H, (0.8 + r() * 3.2) * u, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.032);
  ctx.scale(0.9, 0.9);
  ctx.translate(-W / 2, -H / 2);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.42)";
  ctx.shadowBlur = 5 * u;
  ctx.shadowOffsetY = 2 * u;
  ctx.fillStyle = "#ffffff";
  roundedRect(ctx, 0, 0, W, H, 4.5 * u);
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundedRect(ctx, 0, 0, W, H, 4.5 * u);
  ctx.clip();
  LAYOUT.hero(c);
  ctx.restore();
  ctx.save();
  ctx.translate(W / 2, 0);
  ctx.rotate(-0.05);
  ctx.fillStyle = "rgba(255,236,170,0.82)";
  ctx.fillRect(-10 * u, -3 * u, 20 * u, 6 * u);
  ctx.restore();
  ctx.restore();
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
  if (c.look.after) c.look.after(c);
  return canvas;
}
