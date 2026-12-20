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

// A tiny repeatable random number generator, so the confetti / stars sit in the same places every time
// (the preview, the download and the Telegram picture must match exactly).
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawBackground(ctx, kind, T, w, h, u) {
  if (kind === "plain") return;
  if (kind === "rings") {
    ctx.strokeStyle = rgba(T.accent, 0.09);
    ctx.lineWidth = 3 * u;
    for (let i = 1; i <= 5; i++) {
      ctx.beginPath();
      ctx.arc(w * 0.88, h * 0.9, i * 150 * u, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (kind === "confetti") {
    const rnd = seeded(7);
    const colors = [T.accent, T.text, T.accent, "#ff6b9a", "#5ad1ff", "#9dff7a"];
    const n = Math.round((w * h) / 17000);
    for (let i = 0; i < n; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const sz = (10 + rnd() * 16) * u;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rnd() * Math.PI);
      ctx.fillStyle = rgba(colors[Math.floor(rnd() * colors.length)], 0.22 + rnd() * 0.3);
      if (rnd() < 0.3) {
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(-sz / 2, -sz / 4, sz, sz / 2);
      ctx.restore();
    }
  } else if (kind === "flames") {
    const rnd = seeded(11);
    const n = Math.max(6, Math.round(w / (95 * u)));
    for (let i = 0; i < n; i++) {
      const cx = ((i + 0.5 + (rnd() - 0.5) * 0.6) / n) * w;
      const fh = (0.16 + rnd() * 0.2) * Math.min(h, w * 1.1);
      const fw = (w / n) * (0.7 + rnd() * 0.5);
      const g = ctx.createLinearGradient(0, h, 0, h - fh);
      g.addColorStop(0, "rgba(255, 80, 0, 0.34)");
      g.addColorStop(0.55, "rgba(255, 150, 20, 0.2)");
      g.addColorStop(1, "rgba(255, 210, 60, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - fw / 2, h);
      ctx.bezierCurveTo(cx - fw / 2, h - fh * 0.45, cx - fw * 0.1, h - fh * 0.55, cx, h - fh);
      ctx.bezierCurveTo(cx + fw * 0.1, h - fh * 0.55, cx + fw / 2, h - fh * 0.45, cx + fw / 2, h);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === "stars") {
    const rnd = seeded(5);
    const n = Math.round((w * h) / 9000);
    for (let i = 0; i < n; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const r = (1.2 + rnd() * 3.2) * u;
      ctx.fillStyle = rgba(rnd() < 0.5 ? T.text : T.accent, 0.12 + rnd() * 0.4);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      if (r > 3.6 * u) {
        // a few bigger ones get a little four-point sparkle
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 1.5 * u;
        ctx.beginPath();
        ctx.moveTo(x - r * 3, y);
        ctx.lineTo(x + r * 3, y);
        ctx.moveTo(x, y - r * 3);
        ctx.lineTo(x, y + r * 3);
        ctx.stroke();
      }
    }
  }
}

/**
 * Draw the card. `f` is a cleaned spec (cleanCardFields). `coin` is an optional loaded image of the coin.
 * Returns { w, h } (the pixel size of the card).
 */
export function drawCard(ctx, f, coin) {
  const size = sizeOf(f.size);
  const { w, h } = size;
  const T = themeOf(f.theme);
  const type = typeOf(f.type);
  const layout = f.layout || "classic";
  // One "unit": everything scales with the card. The wide card is a little roomier, the banner is short,
  // and the tall story card draws its words a bit bigger (there is more room).
  const u = size.id === "wide" ? 0.8 : size.id === "banner" ? 0.6 : w / 1080;
  const grow = size.id === "story" ? 1.3 : 1;
  const pad = 70 * u;
  const cv = ctx.canvas;
  cv.width = w;
  cv.height = h;

  // Background: soft diagonal gradient, a glow, the chosen decoration and a thin border.
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, T.bg1);
  g.addColorStop(1, T.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  if (f.bg !== "plain") {
    const glow = ctx.createRadialGradient(w * 0.85, h * 0.15, 0, w * 0.85, h * 0.15, Math.max(w, h) * 0.7);
    glow.addColorStop(0, rgba(T.accent, T.dark ? 0.26 : 0.2));
    glow.addColorStop(1, rgba(T.accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }
  drawBackground(ctx, f.bg || "rings", T, w, h, u);

  // Split layout: a coloured band down the left side holds the picture.
  const split = layout === "split";
  const bandW = split ? Math.round(w * (w > h ? 0.3 : 0.4)) : 0;
  if (split) {
    ctx.fillStyle = rgba(T.accent, T.dark ? 0.14 : 0.18);
    ctx.fillRect(0, 0, bandW, h);
    ctx.fillStyle = rgba(T.accent, 0.55);
    ctx.fillRect(bandW, 0, 4 * u, h);
  }
  ctx.strokeStyle = rgba(T.accent, 0.55);
  ctx.lineWidth = 4 * u;
  roundRect(ctx, 24 * u, 24 * u, w - 48 * u, h - 48 * u, 28 * u);
  ctx.stroke();

  // Where the words go: left-aligned (classic, split, poster) or centred.
  const center = layout === "center" || layout === "number" || layout === "stats";
  const left = split ? bandW + pad * 0.8 : pad; // left edge of the words
  const maxW = w - left - pad;
  const ax = center ? left + maxW / 2 : left; // anchor x for the words
  const align = center ? "center" : "left";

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

  // Footer (fixed at the bottom). Left-aligned cards: the site name on the left and the disclaimer on the right;
  // when both don't fit on one line the disclaimer goes on its own line above. Centred cards: both centred, stacked.
  const footY = h - pad;
  const DISC = "Not financial advice. Crypto is risky.";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = align;
  let footerTop = footY;
  const footFont = `700 ${Math.round(32 * u)}px ${SANS}`;
  const discFont = `400 ${Math.round(24 * u)}px ${SANS}`;
  if (f.footer) {
    ctx.font = footFont;
    // A very long bottom line shrinks until it fits.
    let fs = 32 * u;
    while (ctx.measureText(f.footer).width > maxW && fs > 16 * u) {
      fs *= 0.95;
      ctx.font = `700 ${Math.round(fs)}px ${SANS}`;
    }
    const footW = ctx.measureText(f.footer).width;
    ctx.fillStyle = rgba(T.text, 0.72);
    ctx.fillText(f.footer, ax, footY);
    footerTop = footY - 40 * u;
    if (f.disclaimer) {
      ctx.font = discFont;
      ctx.fillStyle = rgba(T.text, 0.5);
      if (!center && footW + ctx.measureText(DISC).width + 40 * u <= maxW) {
        ctx.textAlign = "right";
        ctx.fillText(DISC, w - pad, footY);
      } else {
        ctx.fillText(DISC, ax, footY - 42 * u);
        footerTop = footY - 82 * u;
      }
    }
  } else if (f.disclaimer) {
    ctx.font = discFont;
    ctx.fillStyle = rgba(T.text, 0.5);
    ctx.fillText(DISC, ax, footY);
    footerTop = footY - 34 * u;
  }

  // Body: the picture, title, numbers, message and date, shrunk together until they all fit between header and footer.
  const top = headY + coinSize + 46 * u;
  const bottom = footerTop - 34 * u;
  const wide = w > h;
  const stats = layout === "stats" ? f.stats || [] : [];
  const showEmoji = Boolean(f.emoji) && !split; // in the split layout the picture lives in the band

  const build = (s) => {
    const blocks = [];
    const gap = 26 * u * s * grow;
    const k = s * grow;
    const addEmoji = () => showEmoji && blocks.push({ kind: "emoji", h: (wide ? 84 : 118) * u * k, size: (wide ? 72 : 104) * u * k });
    const addTitle = () => {
      if (!f.title) return;
      const poster = layout === "poster";
      const small = layout === "number";
      const maxLines = poster ? 4 : 3;
      let size = (wide ? 118 : 138) * u * k * (poster ? 1.5 : small ? 0.62 : 1);
      let lines;
      for (;;) {
        ctx.font = `400 ${Math.round(size)}px ${HEAD}`;
        lines = wrap(ctx, f.title.toUpperCase(), maxW);
        if (lines.length <= maxLines || size < 56 * u * 0.6) break;
        size *= 0.93;
      }
      blocks.push({ kind: "title", lines, size, h: lines.length * size * 1.0 });
    };
    const addNumber = () => {
      if (!f.bigNumber) return;
      let size = (wide ? 190 : 240) * u * k * (layout === "number" ? 1.45 : 1);
      ctx.font = `400 ${Math.round(size)}px ${HEAD}`;
      while (ctx.measureText(f.bigNumber).width > maxW && size > 60 * u * 0.6) {
        size *= 0.94;
        ctx.font = `400 ${Math.round(size)}px ${HEAD}`;
      }
      blocks.push({ kind: "number", size, h: size * 0.92 });
    };
    const addLabel = () => {
      if (!f.bigLabel) return;
      let size = 40 * u * k;
      ctx.font = `700 ${Math.round(size)}px ${SANS}`;
      while (ctx.measureText(f.bigLabel).width > maxW && size > 16 * u) {
        size *= 0.94; // a long caption shrinks until it fits
        ctx.font = `700 ${Math.round(size)}px ${SANS}`;
      }
      blocks.push({ kind: "label", size, h: size * 1.25 }); // also shown on its own, without a number
    };
    const addStats = () => {
      if (!stats.length) return;
      const colW = maxW / stats.length;
      let vs = (wide ? 120 : 150) * u * k;
      for (const st of stats) {
        ctx.font = `400 ${Math.round(vs)}px ${HEAD}`;
        while (ctx.measureText(st.value).width > colW * 0.88 && vs > 40 * u * 0.6) {
          vs *= 0.94;
          ctx.font = `400 ${Math.round(vs)}px ${HEAD}`;
        }
      }
      const ls = Math.max(14 * u, Math.min(32 * u * k, vs * 0.28));
      ctx.font = `700 ${Math.round(ls)}px ${SANS}`;
      const lab = stats.map((st) => wrap(ctx, st.label, colW * 0.88).slice(0, 2));
      const rows = Math.max(1, ...lab.map((l) => l.length));
      blocks.push({ kind: "stats", vs, ls, lab, colW, h: vs * 0.95 + 14 * u + rows * ls * 1.3 });
    };
    const addMessage = () => {
      if (!f.message) return;
      let size = (wide ? 40 : 46) * u * k;
      let lines;
      for (;;) {
        ctx.font = `400 ${Math.round(size)}px ${SANS}`;
        lines = wrap(ctx, f.message, maxW);
        if (lines.length <= 6 || size < 26 * u * 0.6) break;
        size *= 0.93;
      }
      blocks.push({ kind: "message", lines, size, h: lines.length * size * 1.36 });
    };
    const addDate = () => {
      if (!f.dateLine) return;
      let size = 42 * u * k;
      ctx.font = `700 ${Math.round(size)}px ${SANS}`;
      while (ctx.measureText(f.dateLine).width + 48 * u > maxW && size > 20 * u * 0.6) {
        size *= 0.94; // a long date line shrinks until it fits inside its outline
        ctx.font = `700 ${Math.round(size)}px ${SANS}`;
      }
      blocks.push({ kind: "date", size, h: size * 1.6 });
    };
    addEmoji();
    if (layout === "number") {
      addNumber();
      addLabel();
      addTitle();
    } else {
      addTitle();
      if (layout === "stats") addStats(); // the row of numbers takes the place of the single big number
      else {
        addNumber();
        addLabel();
      }
    }
    addMessage();
    addDate();
    const total = blocks.reduce((a, b) => a + b.h, 0) + gap * Math.max(0, blocks.length - 1);
    return { blocks, gap, total };
  };
  let layoutBox = build(1);
  for (let s = 0.95; layoutBox.total > bottom - top && s > 0.3; s -= 0.05) layoutBox = build(s);

  // Split layout: the picture, large, in the middle of the band.
  if (split && f.emoji) {
    const es = Math.min(bandW * 0.55, h * 0.3);
    ctx.font = `${Math.round(es)}px ${EMOJI}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = T.text;
    ctx.fillText(f.emoji, bandW / 2, h / 2 + es * 0.05);
  }

  let y = top + Math.max(0, (bottom - top - layoutBox.total) / 2);
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  for (const b of layoutBox.blocks) {
    if (b.kind === "emoji") {
      ctx.font = `${Math.round(b.size)}px ${EMOJI}`;
      ctx.fillStyle = T.text;
      ctx.fillText(f.emoji, ax, y);
    } else if (b.kind === "title") {
      ctx.font = `400 ${Math.round(b.size)}px ${HEAD}`;
      b.lines.forEach((ln, i) => {
        // On the poster the last line takes the accent colour.
        ctx.fillStyle = layout === "poster" && i === b.lines.length - 1 && b.lines.length > 1 ? T.accent : T.text;
        ctx.fillText(ln, ax, y + i * b.size);
      });
    } else if (b.kind === "number") {
      ctx.font = `400 ${Math.round(b.size)}px ${HEAD}`;
      ctx.fillStyle = T.accent;
      ctx.fillText(f.bigNumber, ax, y);
    } else if (b.kind === "label") {
      ctx.font = `700 ${Math.round(b.size)}px ${SANS}`;
      ctx.fillStyle = rgba(T.text, 0.85);
      ctx.fillText(f.bigLabel, ax, y);
    } else if (b.kind === "stats") {
      stats.forEach((st, i) => {
        const cx = left + b.colW * i + b.colW / 2;
        if (i > 0) {
          ctx.strokeStyle = rgba(T.accent, 0.35);
          ctx.lineWidth = 3 * u;
          ctx.beginPath();
          ctx.moveTo(left + b.colW * i, y + b.vs * 0.1);
          ctx.lineTo(left + b.colW * i, y + b.h - 6 * u);
          ctx.stroke();
        }
        ctx.textAlign = "center";
        ctx.font = `400 ${Math.round(b.vs)}px ${HEAD}`;
        ctx.fillStyle = T.accent;
        ctx.fillText(st.value, cx, y);
        ctx.font = `700 ${Math.round(b.ls)}px ${SANS}`;
        ctx.fillStyle = rgba(T.text, 0.85);
        b.lab[i].forEach((ln, j) => ctx.fillText(ln, cx, y + b.vs * 0.95 + 14 * u + j * b.ls * 1.3));
      });
      ctx.textAlign = align;
    } else if (b.kind === "message") {
      ctx.font = `400 ${Math.round(b.size)}px ${SANS}`;
      ctx.fillStyle = rgba(T.text, 0.9);
      b.lines.forEach((ln, i) => ctx.fillText(ln, ax, y + i * b.size * 1.36));
    } else if (b.kind === "date") {
      ctx.font = `700 ${Math.round(b.size)}px ${SANS}`;
      const tw = Math.min(ctx.measureText(f.dateLine).width + 48 * u, maxW);
      const px = center ? ax - tw / 2 : left;
      ctx.strokeStyle = T.accent;
      ctx.lineWidth = 3 * u;
      roundRect(ctx, px, y, tw, b.h, b.h / 2);
      ctx.stroke();
      ctx.fillStyle = T.accent;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(f.dateLine, px + 24 * u, y + b.h / 2 + 1 * u);
      ctx.textBaseline = "top";
      ctx.textAlign = align;
    }
    y += b.h + layoutBox.gap;
  }
  return { w, h };
}
