// The link card as a small picture the owner can download or share straight from their phone.
// Drawn in the owner's browser (so Hindi / Gujarati names and emoji come out right, and nothing is
// uploaded) and saved as a JPEG: flat colours compress very well, so the file is only a few tens of KB.
// Browser only.
import { defaultLine, LINK_CARD_STYLES, shareChip } from "@/lib/linkCardCore";

export const CARD_SHAPES = {
  square: { w: 960, h: 960, label: "Square", hint: "Instagram, WhatsApp status" },
  wide: { w: 1000, h: 525, label: "Wide", hint: "WhatsApp, Facebook" },
};
const FONT = `system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Noto Sans Gujarati", "Helvetica Neue", Arial, sans-serif`;

/** Split text into at most `maxLines` lines that fit `maxW` (long words are cut). */
function wrapLines(ctx, text, maxW, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width <= maxW || !cur) cur = t;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const keep = lines.slice(0, maxLines);
    let last = keep[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    keep[maxLines - 1] = `${last}…`;
    return keep;
  }
  return lines;
}

/** Draw the card on a canvas. c = { name, style, target, line } as saved. */
export function drawLinkCard(canvas, c, shapeKey = "square") {
  const shape = CARD_SHAPES[shapeKey] || CARD_SHAPES.square;
  const { w, h } = shape;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const s = LINK_CARD_STYLES[c.style] || LINK_CARD_STYLES.sunset;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, s.from);
  g.addColorStop(1, s.to);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // two soft circles for a little depth (cheap in a JPEG)
  ctx.fillStyle = s.text;
  ctx.globalAlpha = 0.07;
  ctx.beginPath();
  ctx.arc(w * 0.9, h * 0.1, h * 0.32, 0, Math.PI * 2);
  ctx.arc(w * 0.08, h * 0.95, h * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  const maxW = w * 0.82;
  const square = shapeKey === "square";
  // shop name: the biggest size that fits in at most 3 lines
  let size = square ? 105 : 80;
  let lines;
  for (;;) {
    ctx.font = `800 ${size}px ${FONT}`;
    lines = wrapLines(ctx, c.name, maxW, 3);
    const fits = lines.every((l) => ctx.measureText(l).width <= maxW) && (lines.length <= 2 || size <= 56);
    if (fits || size <= 40) break;
    size -= 6;
  }
  const nameH = lines.length * size * 1.12;
  const lineSize = Math.round(size * 0.42);
  ctx.font = `500 ${lineSize}px ${FONT}`;
  const sub = wrapLines(ctx, c.line || defaultLine(c.target), maxW, 2);
  const subH = sub.length * lineSize * 1.25;
  const chipSize = Math.round(lineSize * 0.9);
  const chipH = chipSize * 2.1;
  const gap = size * 0.4;
  const total = nameH + gap + subH + gap * 1.3 + chipH;
  let y = (h - total) / 2;

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = s.text;
  ctx.font = `800 ${size}px ${FONT}`;
  for (const l of lines) {
    ctx.fillText(l, w / 2, y);
    y += size * 1.12;
  }
  y += gap;
  ctx.font = `500 ${lineSize}px ${FONT}`;
  ctx.globalAlpha = 0.92;
  for (const l of sub) {
    ctx.fillText(l, w / 2, y);
    y += lineSize * 1.25;
  }
  ctx.globalAlpha = 1;
  y += gap * 1.3;
  const label = shareChip(c.target);
  ctx.font = `700 ${chipSize}px ${FONT}`;
  const cw = ctx.measureText(label).width + chipSize * 2.6;
  ctx.fillStyle = s.chip;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(w / 2 - cw / 2, y, cw, chipH, chipH / 2) : ctx.rect(w / 2 - cw / 2, y, cw, chipH);
  ctx.fill();
  ctx.fillStyle = s.chipText;
  ctx.textBaseline = "middle";
  ctx.fillText(label, w / 2, y + chipH / 2 + 1);
}

/** The card as a light JPEG file (about 20–35 KB). */
export function linkCardFile(c, shapeKey = "square", fileName = "card.jpg") {
  const canvas = document.createElement("canvas");
  drawLinkCard(canvas, c, shapeKey);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ? new File([b], fileName, { type: "image/jpeg" }) : null), "image/jpeg", 0.72));
}
