// Draws a community card on a canvas (browser only). The same drawing is used for the live preview,
// the PNG download and the picture posted to Telegram, so what you see is exactly what is sent.
import { sizeOf, themeOf, typeOf } from "./coinCards.js";

const SANS = `"RBGeist", system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif`;
const HEAD = `"RBBebas", "Arial Narrow", Impact, ${SANS}`;
const EMOJI = `"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Break text into lines no wider than maxW with the current font (keeps long words from overflowing). */
function wrap(ctx, text, maxW) {
  const lines = [];
  let line = "";
  const push = () => {
    if (line) lines.push(line);
    line = "";
  };
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    if (ctx.measureText(word).width > maxW) {
      push();
      for (const ch of Array.from(word)) {
        if (line && ctx.measureText(line + ch).width > maxW) push();
        line += ch;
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
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Draw the card. `f` is a cleaned spec (cleanCardFields). `coin` is an optional loaded image of the coin.
 * Returns { w, h } (the pixel size of the card).
 */
export function drawCard(ctx, f, coin) {
  const { w, h } = sizeOf(f.size);
  const T = themeOf(f.theme);
  const type = typeOf(f.type);
  const u = w > h ? 0.8 : w / 1080; // one "unit": everything scales with the card (the wide card is a little roomier)
  const pad = 70 * u;
  const cv = ctx.canvas;
  cv.width = w;
  cv.height = h;

  // Background: soft diagonal gradient, a glow, faint rings and a thin border.
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, T.bg1);
  g.addColorStop(1, T.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w * 0.85, h * 0.15, 0, w * 0.85, h * 0.15, Math.max(w, h) * 0.7);
  glow.addColorStop(0, rgba(T.accent, T.dark ? 0.26 : 0.2));
  glow.addColorStop(1, rgba(T.accent, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = rgba(T.accent, 0.09);
  ctx.lineWidth = 3 * u;
  for (let i = 1; i <= 5; i++) {
    ctx.beginPath();
    ctx.arc(w * 0.88, h * 0.9, i * 150 * u, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba(T.accent, 0.55);
  ctx.lineWidth = 4 * u;
  roundRect(ctx, 24 * u, 24 * u, w - 48 * u, h - 48 * u, 28 * u);
  ctx.stroke();

  // Header: coin + RBT on the left, the kind of card on the right.
  const headY = pad;
  let x = pad;
  const coinSize = 92 * u;
  if (f.logo) {
    if (coin) ctx.drawImage(coin, x, headY, coinSize, coinSize);
    else {
      ctx.fillStyle = T.accent;
      ctx.beginPath();
      ctx.arc(x + coinSize / 2, headY + coinSize / 2, coinSize / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    x += coinSize + 22 * u;
    ctx.fillStyle = T.accent;
    ctx.font = `400 ${Math.round(74 * u)}px ${HEAD}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText("RBT", x, headY + coinSize / 2 + 3 * u);
  }
  const kicker = type.kicker;
  ctx.font = `700 ${Math.round(30 * u)}px ${SANS}`;
  const kw = ctx.measureText(kicker).width + 52 * u;
  const kh = 58 * u;
  const kx = w - pad - kw;
  const ky = headY + coinSize / 2 - kh / 2;
  ctx.fillStyle = T.accent;
  roundRect(ctx, kx, ky, kw, kh, kh / 2);
  ctx.fill();
  ctx.fillStyle = T.onAccent;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(kicker, kx + kw / 2, ky + kh / 2 + 1 * u);

  // Footer (fixed at the bottom): the site name on the left, the disclaimer on the right.
  const footY = h - pad;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  let footerTop = footY;
  ctx.fillStyle = rgba(T.text, 0.72);
  if (f.footer) {
    ctx.font = `700 ${Math.round(32 * u)}px ${SANS}`;
    ctx.fillText(f.footer, pad, footY);
    footerTop = footY - 40 * u;
  }
  if (f.disclaimer) {
    ctx.font = `400 ${Math.round(24 * u)}px ${SANS}`;
    ctx.fillStyle = rgba(T.text, 0.5);
    const y = f.footer ? footY : footY;
    if (f.footer) {
      ctx.textAlign = "right";
      ctx.fillText("Not financial advice. Crypto is risky.", w - pad, y);
    } else {
      ctx.textAlign = "left";
      ctx.fillText("Not financial advice. Crypto is risky.", pad, y);
      footerTop = footY - 34 * u;
    }
  }

  // Body: emoji, title, big number, message and date, shrunk together until they all fit between header and footer.
  const top = headY + coinSize + 46 * u;
  const bottom = footerTop - 34 * u;
  const maxW = w - pad * 2;
  const wide = w > h;

  const build = (s) => {
    const blocks = [];
    const gap = 26 * u * s;
    if (f.emoji) blocks.push({ kind: "emoji", h: (wide ? 84 : 118) * u * s, size: (wide ? 72 : 104) * u * s });
    if (f.title) {
      let size = (wide ? 118 : 138) * u * s;
      let lines;
      for (;;) {
        ctx.font = `400 ${Math.round(size)}px ${HEAD}`;
        lines = wrap(ctx, f.title.toUpperCase(), maxW);
        if (lines.length <= 3 || size < 56 * u) break;
        size *= 0.93;
      }
      blocks.push({ kind: "title", lines, size, h: lines.length * size * 1.0 });
    }
    if (f.bigNumber) {
      let size = (wide ? 190 : 240) * u * s;
      ctx.font = `400 ${Math.round(size)}px ${HEAD}`;
      while (ctx.measureText(f.bigNumber).width > maxW && size > 60 * u) {
        size *= 0.94;
        ctx.font = `400 ${Math.round(size)}px ${HEAD}`;
      }
      blocks.push({ kind: "number", size, h: size * 0.92 });
      if (f.bigLabel) blocks.push({ kind: "label", size: 40 * u * s, h: 40 * u * s * 1.25 });
    }
    if (f.message) {
      let size = (wide ? 40 : 46) * u * s;
      let lines;
      for (;;) {
        ctx.font = `400 ${Math.round(size)}px ${SANS}`;
        lines = wrap(ctx, f.message, maxW);
        if (lines.length <= 6 || size < 26 * u) break;
        size *= 0.93;
      }
      blocks.push({ kind: "message", lines, size, h: lines.length * size * 1.36 });
    }
    if (f.dateLine) blocks.push({ kind: "date", size: 42 * u * s, h: 42 * u * s * 1.6 });
    const total = blocks.reduce((a, b) => a + b.h, 0) + gap * Math.max(0, blocks.length - 1);
    return { blocks, gap, total };
  };
  let layout = build(1);
  for (let s = 0.95; layout.total > bottom - top && s > 0.45; s -= 0.05) layout = build(s);

  let y = top + Math.max(0, (bottom - top - layout.total) / 2);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  for (const b of layout.blocks) {
    if (b.kind === "emoji") {
      ctx.font = `${Math.round(b.size)}px ${EMOJI}`;
      ctx.fillStyle = T.text;
      ctx.fillText(f.emoji, pad, y);
    } else if (b.kind === "title") {
      ctx.font = `400 ${Math.round(b.size)}px ${HEAD}`;
      ctx.fillStyle = T.text;
      b.lines.forEach((ln, i) => ctx.fillText(ln, pad, y + i * b.size));
    } else if (b.kind === "number") {
      ctx.font = `400 ${Math.round(b.size)}px ${HEAD}`;
      ctx.fillStyle = T.accent;
      ctx.fillText(f.bigNumber, pad, y);
    } else if (b.kind === "label") {
      ctx.font = `700 ${Math.round(b.size)}px ${SANS}`;
      ctx.fillStyle = rgba(T.text, 0.85);
      ctx.fillText(f.bigLabel, pad, y);
    } else if (b.kind === "message") {
      ctx.font = `400 ${Math.round(b.size)}px ${SANS}`;
      ctx.fillStyle = rgba(T.text, 0.9);
      b.lines.forEach((ln, i) => ctx.fillText(ln, pad, y + i * b.size * 1.36));
    } else if (b.kind === "date") {
      ctx.font = `700 ${Math.round(b.size)}px ${SANS}`;
      const tw = ctx.measureText(f.dateLine).width + 48 * u;
      ctx.strokeStyle = T.accent;
      ctx.lineWidth = 3 * u;
      roundRect(ctx, pad, y, Math.min(tw, maxW), b.h, b.h / 2);
      ctx.stroke();
      ctx.fillStyle = T.accent;
      ctx.textBaseline = "middle";
      ctx.fillText(f.dateLine, pad + 24 * u, y + b.h / 2 + 1 * u);
      ctx.textBaseline = "top";
    }
    y += b.h + layout.gap;
  }
  return { w, h };
}
