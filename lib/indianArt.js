// Twenty Indian-flavour designs, drawn in code (no stock images, so nothing to license).
// One source for two places: the printed QR poster (rendered on the server as SVG) and the offer
// banners (drawn on a canvas in the browser). Every shape is an SVG path string, so the same drawing
// works for both: `primsToSvg` for the poster, `drawPrims` (Path2D) for the banner canvas.
//
// Pure functions with no imports, so `npm test` can run them with plain Node.
//   art(W, H, { b })  →  { bg: prims[], fg: prims[] }   (bg is drawn under the content, fg over it)
// W×H is the canvas in pixels. `b` is a bottom inset (the poster has a solid footer band there).

const TAU = Math.PI * 2;
const n = (x) => Math.round(x * 10) / 10;
const xy = (x, y) => `${n(x)} ${n(y)}`;

export const fill = (d, f, o = 1) => ({ d, f, o });
export const line = (d, s, w, o = 1) => ({ d, s, w, o });

// ── path helpers ──
const circ = (cx, cy, r) => `M${xy(cx - r, cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0z`;
const poly = (pts) => `M${pts.map((p) => xy(p[0], p[1])).join("L")}z`;
const polyline = (pts) => `M${pts.map((p) => xy(p[0], p[1])).join("L")}`;
const seg = (x1, y1, x2, y2) => `M${xy(x1, y1)}L${xy(x2, y2)}`;
const ellipse = (cx, cy, rx, ry, rot = 0) => {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const p1 = xy(cx - rx * c, cy - rx * s);
  const p2 = xy(cx + rx * c, cy + rx * s);
  const deg = n((rot * 180) / Math.PI);
  return `M${p1}A${n(rx)} ${n(ry)} ${deg} 1 0 ${p2}A${n(rx)} ${n(ry)} ${deg} 1 0 ${p1}z`;
};
const rectD = (x, y, w, h) => `M${xy(x, y)}h${n(w)}v${n(h)}h${n(-w)}z`;
const star = (cx, cy, R, r, k, rot = -Math.PI / 2) => {
  const pts = [];
  for (let i = 0; i < k * 2; i++) {
    const a = rot + (i * Math.PI) / k;
    const rr = i % 2 ? r : R;
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return poly(pts);
};
/** Several circles in one path, spread round a ring. */
const ringDots = (cx, cy, R, count, r, off = 0) => {
  let d = "";
  for (let i = 0; i < count; i++) {
    const a = off + (i * TAU) / count;
    d += circ(cx + R * Math.cos(a), cy + R * Math.sin(a), r);
  }
  return d;
};
const dotList = (pts, r) => pts.map((p) => circ(p[0], p[1], r)).join("");
/** A leaf / petal growing from (bx,by) in direction `a`, length L, half-width Wd. */
const petal = (bx, by, a, L, Wd) => {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const px = -dy;
  const py = dx;
  const p = (t, s) => xy(bx + dx * L * t + px * Wd * s, by + dy * L * t + py * Wd * s);
  return `M${xy(bx, by)}C${p(0.25, 1)} ${p(0.8, 0.9)} ${p(1, 0)}C${p(0.8, -0.9)} ${p(0.25, -1)} ${xy(bx, by)}z`;
};
const rosette = (cx, cy, r0, L, count, Wd, off = -Math.PI / 2) => {
  let d = "";
  for (let i = 0; i < count; i++) {
    const a = off + (i * TAU) / count;
    d += petal(cx + r0 * Math.cos(a), cy + r0 * Math.sin(a), a, L, Wd);
  }
  return d;
};
/** Move/scale/rotate a shape written in a small local space (absolute M L C Q Z commands only). */
function tf(cmds, cx, cy, s = 1, a = 0, fx = 1) {
  const c = Math.cos(a);
  const si = Math.sin(a);
  const pt = (x, y) => {
    const X = x * fx * s;
    const Y = y * s;
    return xy(cx + X * c - Y * si, cy + X * si + Y * c);
  };
  return cmds
    .map(([k, ...v]) => {
      if (k === "Z") return "z";
      let out = k;
      for (let i = 0; i < v.length; i += 2) out += (i ? " " : "") + pt(v[i], v[i + 1]);
      return out;
    })
    .join("");
}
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
const quad = (x1, y1, cx, cy, x2, y2, t) => [(1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2, (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2];
/** n+1 points along a sagging string from (x1,y1) to (x2,y2). */
const swagPoints = (x1, y1, x2, y2, sag, count) => {
  const pts = [];
  for (let i = 0; i <= count; i++) pts.push(quad(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2 + sag * 2, x2, y2, i / count));
  return pts;
};
const swagD = (x1, y1, x2, y2, sag) => `M${xy(x1, y1)}Q${xy((x1 + x2) / 2, (y1 + y2) / 2 + sag * 2)} ${xy(x2, y2)}`;

// ── motifs (each returns a list of prims) ──
const marigold = (cx, cy, r, a = "#f59e0b", b = "#e8590c", c = "#7a2e00") => [
  fill(ringDots(cx, cy, r * 0.62, 12, r * 0.3), a),
  fill(ringDots(cx, cy, r * 0.36, 8, r * 0.27, 0.2), b),
  fill(circ(cx, cy, r * 0.2), c),
];
const leafFan = (cx, cy, r, color, count = 6, o = 1) => [fill(rosette(cx, cy, r * 0.3, r * 0.9, count, r * 0.18, -Math.PI / 2 - 0.4), color, o)];

function mandala(cx, cy, R, c1, c2, c3, o = 1) {
  return [
    fill(ringDots(cx, cy, R * 0.96, 36, R * 0.026), c3, o),
    fill(rosette(cx, cy, R * 0.56, R * 0.4, 18, R * 0.11), c1, o * 0.95),
    fill(rosette(cx, cy, R * 0.5, R * 0.28, 18, R * 0.07, -Math.PI / 2 + Math.PI / 18), c2, o),
    line(circ(cx, cy, R * 0.5), c3, R * 0.014, o),
    fill(rosette(cx, cy, R * 0.14, R * 0.34, 9, R * 0.1), c1, o),
    fill(circ(cx, cy, R * 0.15), c2, o),
    fill(star(cx, cy, R * 0.13, R * 0.06, 8), c3, o),
  ];
}

function diya(cx, cy, s, body = "#c2410c", flame = "#ffd23f", glowOp = 0.18) {
  const bowl = [["M", -1, 0], ["L", 1.25, -0.15], ["Q", 0.6, 0.9, 0, 0.9], ["Q", -0.8, 0.9, -1, 0], ["Z"]];
  const fl = [["M", 0, -1.55], ["C", 0.55, -0.85, 0.4, -0.15, 0, -0.1], ["C", -0.4, -0.15, -0.55, -0.85, 0, -1.55], ["Z"]];
  return [
    fill(circ(cx, cy - s * 0.7, s * 2.1), flame, glowOp * 0.5),
    fill(circ(cx, cy - s * 0.7, s * 1.3), flame, glowOp),
    fill(tf(bowl, cx, cy, s), body),
    fill(tf(fl, cx, cy, s), flame),
    fill(tf([["M", 0, -1.0], ["C", 0.2, -0.7, 0.15, -0.3, 0, -0.25], ["C", -0.15, -0.3, -0.2, -0.7, 0, -1.0], ["Z"]], cx, cy, s), "#fff6c9"),
    line(tf([["M", -0.8, 0.12], ["Q", 0, 0.45, 1, 0.1]], cx, cy, s), flame, s * 0.08, 0.9),
  ];
}

function kite(cx, cy, w, h, ang, color, color2) {
  const pt = (x, y) => [cx + x * Math.cos(ang) - y * Math.sin(ang), cy + x * Math.sin(ang) + y * Math.cos(ang)];
  const top = pt(0, -h * 0.55);
  const right = pt(w / 2, -h * 0.1);
  const bottom = pt(0, h * 0.45);
  const left = pt(-w / 2, -h * 0.1);
  const mid = pt(0, -h * 0.1);
  const tail = [];
  for (let i = 1; i <= 8; i++) tail.push(pt(Math.sin(i * 1.3) * w * 0.18, h * 0.45 + i * h * 0.17));
  const tailD = `M${xy(bottom[0], bottom[1])}${tail.map((p) => `L${xy(p[0], p[1])}`).join("")}`;
  const bows = tail.filter((_, i) => i % 2 === 1).map((p, i) => ellipse(p[0], p[1], w * 0.11, w * 0.05, ang + (i % 2 ? 0.7 : -0.7))).join("");
  return [
    line(tailD, color, w * 0.025, 0.9),
    fill(bows, color2, 0.95),
    fill(poly([top, right, mid, left]), color),
    fill(poly([left, mid, right, bottom]), color2),
    line(`${seg(top[0], top[1], bottom[0], bottom[1])}${seg(left[0], left[1], right[0], right[1])}`, "#ffffff", w * 0.02, 0.8),
  ];
}

const PAISLEY = [["M", 0, 1], ["C", -0.75, 1, -1, 0.3, -0.65, -0.25], ["C", -0.35, -0.75, 0.25, -0.85, 0.7, -1.15], ["C", 0.45, -0.55, 0.8, -0.15, 0.8, 0.3], ["C", 0.8, 0.75, 0.45, 1, 0, 1], ["Z"]];
function paisley(cx, cy, s, a, c1, c2, o = 1) {
  return [
    fill(tf(PAISLEY, cx, cy, s, a), c1, o),
    fill(tf(PAISLEY, cx - Math.sin(a) * s * 0.02, cy, s * 0.62, a), c2, o),
    fill(ringDots(cx + Math.sin(a) * s * 0.05, cy + Math.cos(a) * s * 0.18, s * 0.2, 5, s * 0.045, a), c1, o),
  ];
}

function lotus(cx, cy, s, c1, c2, o = 1) {
  const back = [-90, -90 - 36, -90 + 36, -90 - 72, -90 + 72].map((deg) => petal(cx, cy, (deg * Math.PI) / 180, s * (Math.abs(deg + 90) > 60 ? 0.75 : 1), s * 0.3)).join("");
  const front = [-90 - 18, -90 + 18, -90 - 54, -90 + 54, -90].map((deg) => petal(cx, cy, (deg * Math.PI) / 180, s * (Math.abs(deg + 90) > 40 ? 0.62 : 0.8), s * 0.24)).join("");
  return [fill(back, c1, o * 0.9), fill(front, c2, o), line(petal(cx, cy, -Math.PI / 2, s * 0.8, s * 0.24), c1, s * 0.025, o * 0.6)];
}

function feather(cx, cy, s, a, c1, c2, c3, c4) {
  const dir = a - Math.PI / 2; // 0 = pointing up
  const ex = cx + Math.cos(dir) * s * 1.7;
  const ey = cy + Math.sin(dir) * s * 1.7;
  const rot = a;
  return [
    line(seg(cx, cy, ex, ey), c4, s * 0.06, 0.9),
    fill(ellipse(ex + Math.cos(dir) * s * 0.55, ey + Math.sin(dir) * s * 0.55, s * 0.46, s * 0.66, rot), c1, 0.95),
    fill(ellipse(ex + Math.cos(dir) * s * 0.55, ey + Math.sin(dir) * s * 0.55, s * 0.33, s * 0.5, rot), c2),
    fill(ellipse(ex + Math.cos(dir) * s * 0.55, ey + Math.sin(dir) * s * 0.55, s * 0.2, s * 0.32, rot), c3),
    fill(ellipse(ex + Math.cos(dir) * s * 0.6, ey + Math.sin(dir) * s * 0.6, s * 0.09, s * 0.14, rot), c4),
  ];
}

function warli(cx, cy, s, pose, color) {
  // pose 0 arms out, 1 arms up
  const T = (x, y) => xy(cx + x * s, cy + y * s);
  const body = `M${T(-0.5, -1.3)}L${T(0.5, -1.3)}L${T(0, -0.3)}zM${T(0, -0.3)}L${T(-0.5, 0.7)}L${T(0.5, 0.7)}z`;
  const arms = pose ? `M${T(-0.45, -1.2)}L${T(-0.95, -1.9)}M${T(0.45, -1.2)}L${T(0.95, -1.9)}` : `M${T(-0.45, -1.2)}L${T(-1.1, -0.7)}M${T(0.45, -1.2)}L${T(1.1, -0.7)}`;
  const legs = `M${T(-0.3, 0.7)}L${T(-0.45, 1.5)}M${T(0.3, 0.7)}L${T(0.45, 1.5)}`;
  return [fill(body + circ(cx, cy - 1.65 * s, 0.25 * s), color), line(arms + legs, color, s * 0.11, 1)];
}

function fish(cx, cy, s, c1, c2, flip = 1) {
  const body = [["M", -1, 0], ["Q", 0, -0.9, 1, 0], ["Q", 0, 0.9, -1, 0], ["Z"]];
  const tail = [["M", 0.85, 0], ["L", 1.7, -0.6], ["Q", 1.45, 0, 1.7, 0.6], ["Z"]];
  const scales = [-0.4, 0, 0.4].map((x) => tf([["M", x, -0.38], ["Q", x + 0.22, 0, x, 0.38]], cx, cy, s, 0, flip)).join("");
  return [
    fill(tf(tail, cx, cy, s, 0, flip), c2),
    fill(tf(body, cx, cy, s, 0, flip), c1),
    line(scales, c2, s * 0.05, 0.9),
    fill(circ(cx - 0.62 * s * flip, cy - 0.1 * s, s * 0.12), "#1b1b1b"),
  ];
}

const bell = (cx, cy, s, c1 = "#d4a017", c2 = "#8a6a0b") => [
  line(seg(cx, cy - s * 2.2, cx, cy - s * 0.95), c2, s * 0.08),
  fill(tf([["M", -0.8, 0.6], ["C", -0.8, -0.3, -0.5, -0.95, 0, -0.95], ["C", 0.5, -0.95, 0.8, -0.3, 0.8, 0.6], ["Z"]], cx, cy, s), c1),
  fill(rectD(cx - s, cy + s * 0.6, s * 2, s * 0.25), c2),
  fill(circ(cx, cy + s * 1.05, s * 0.2), c2),
];

function chaiGlass(cx, cy, s, glass, tea, steamColor) {
  return [
    line(`M${xy(cx - s * 0.3, cy - s * 1.0)}C${xy(cx - s * 0.8, cy - s * 1.4)} ${xy(cx + s * 0.2, cy - s * 1.6)} ${xy(cx - s * 0.2, cy - s * 2.2)}M${xy(cx + s * 0.4, cy - s * 1.0)}C${xy(cx, cy - s * 1.4)} ${xy(cx + s * 0.9, cy - s * 1.6)} ${xy(cx + s * 0.5, cy - s * 2.2)}`, steamColor, s * 0.09, 0.7),
    fill(poly([[cx - s * 0.7, cy - s * 0.6], [cx + s * 0.7, cy - s * 0.6], [cx + s * 0.5, cy + s * 0.9], [cx - s * 0.5, cy + s * 0.9]]), glass, 0.5),
    fill(poly([[cx - s * 0.66, cy - s * 0.3], [cx + s * 0.66, cy - s * 0.3], [cx + s * 0.5, cy + s * 0.9], [cx - s * 0.5, cy + s * 0.9]]), tea),
    line(seg(cx - s * 0.66, cy - s * 0.3, cx + s * 0.66, cy - s * 0.3), "#ffffff", s * 0.06, 0.6),
  ];
}
function kulhad(cx, cy, s, body, stripe, steamColor) {
  return [
    line(`M${xy(cx - s * 0.2, cy - s * 1.0)}C${xy(cx - s * 0.7, cy - s * 1.4)} ${xy(cx + s * 0.3, cy - s * 1.6)} ${xy(cx - s * 0.1, cy - s * 2.2)}`, steamColor, s * 0.09, 0.7),
    fill(poly([[cx - s, cy - s * 0.6], [cx + s, cy - s * 0.6], [cx + s * 0.7, cy + s * 0.9], [cx - s * 0.7, cy + s * 0.9]]), body),
    line(`${seg(cx - s * 0.9, cy - s * 0.15, cx + s * 0.9, cy - s * 0.15)}${seg(cx - s * 0.82, cy + s * 0.25, cx + s * 0.82, cy + s * 0.25)}`, stripe, s * 0.07, 0.8),
    fill(ellipse(cx, cy - s * 0.6, s, s * 0.14), stripe, 0.9),
  ];
}

function splash(cx, cy, R, color, seed) {
  const r = rng(seed);
  let d = circ(cx, cy, R);
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU;
    const dist = R * (1.05 + r() * 0.5);
    d += circ(cx + dist * Math.cos(a), cy + dist * Math.sin(a), R * (0.07 + r() * 0.16));
  }
  const drip = (a) => rectD(cx + R * 0.5 * Math.cos(a) - R * 0.07, cy + R * 0.5 * Math.sin(a), R * 0.14, R * (0.7 + r() * 0.5));
  return [fill(d, color, 0.88), fill(drip(0.9) + drip(1.9) + drip(2.4), color, 0.88)];
}

const gridPoints = (x0, y0, cols, rows, sx, sy) => {
  const pts = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) pts.push([x0 + i * sx, y0 + j * sy]);
  return pts;
};
/** Place a corner motif in all four corners. fn(x, y, ix, iy) with ix/iy = 0|1 (right / bottom). */
const corners = (W, H, b, inX, inY, fn) => {
  const out = [];
  for (const iy of [0, 1]) for (const ix of [0, 1]) out.push(...fn(ix ? W - inX : inX, iy ? H - b - inY : inY, ix, iy));
  return out;
};

// ── the designs ──
// pal = the colours the poster and the banner both use. text must read on bg1 and bg2.
// `head`: "serif" or "sans" font for banner headlines.
export const INDIAN_DESIGNS = [
  {
    id: "diya", label: "Diwali diyas", head: "serif", layout: "hero",
    pal: { bg1: "#2a0b45", bg2: "#0f0420", text: "#ffffff", accent: "#f5b301", accentText: "#2a0b45" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const bg = [...mandala(W / 2, (H - b) / 2, Math.min(W, H) * 0.46, "#f5b301", "#ff7a00", "#ffd23f", 0.07)];
      for (const [x1, x2] of [[0, W / 2], [W / 2, W]]) {
        bg.push(line(swagD(x1, 4 * u, x2, 4 * u, 4.5 * u), "#f5b301", 0.35 * u, 0.8));
        swagPoints(x1, 4 * u, x2, 4 * u, 4.5 * u, 5).forEach(([x, y], i) => bg.push(fill(circ(x, y + 1.6 * u, 2.8 * u), "#ffd23f", 0.16), fill(circ(x, y + 1.6 * u, 1.25 * u), i % 2 ? "#ffb703" : "#ffe58a")));
      }
      const yb = H - b - 5 * u;
      [0.07, 0.19, 0.33, 0.67, 0.81, 0.93].forEach((fx, i) => bg.push(...diya(W * fx, yb, (i % 3 === 1 ? 3.4 : 4.2) * u)));
      const r = rng(11);
      for (let i = 0; i < 14; i++) bg.push(fill(star(r() * W, 14 * u + r() * (H - b - 30 * u), (0.8 + r() * 1.6) * u, 0.25 * u, 4), "#ffd23f", 0.55));
      const fg = [line(rectD(2.2 * u, 2.2 * u, W - 4.4 * u, H - b - 4.4 * u), "#f5b301", 0.3 * u, 0.85), line(rectD(3.2 * u, 3.2 * u, W - 6.4 * u, H - b - 6.4 * u), "#f5b301", 0.18 * u, 0.45)];
      return { bg, fg };
    },
  },
  {
    id: "rangoli", label: "Rangoli", head: "serif", layout: "circle",
    pal: { bg1: "#fff5e1", bg2: "#ffe3b8", text: "#4a1020", accent: "#c2185b", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const bg = [...mandala(W / 2, (H - b) / 2, Math.min(W, H) * 0.44, "#c2185b", "#00897b", "#ff9800", 0.09)];
      bg.push(...corners(W, H, b, 4 * u, 4 * u, (x, y) => mandala(x, y, 21 * u, "#c2185b", "#ff9800", "#00897b")));
      const topDots = [];
      for (let x = 28 * u; x < W - 26 * u; x += 3.4 * u) topDots.push([x, 2.4 * u], [x, H - b - 2.4 * u]);
      bg.push(fill(dotList(topDots, 0.65 * u), "#c2185b", 0.6));
      const fg = [line(rectD(1.4 * u, 1.4 * u, W - 2.8 * u, H - b - 2.8 * u), "#c2185b", 0.25 * u, 0.55)];
      return { bg, fg };
    },
  },
  {
    id: "marigold", label: "Marigold garlands", head: "serif", layout: "arch",
    pal: { bg1: "#fff6dd", bg2: "#ffe2a0", text: "#3d1f00", accent: "#e8590c", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const bg = [];
      for (const [x1, x2] of [[0, W / 2], [W / 2, W]]) {
        bg.push(line(swagD(x1, 2.5 * u, x2, 2.5 * u, 4.5 * u), "#2e7d32", 0.35 * u));
        swagPoints(x1, 2.5 * u, x2, 2.5 * u, 4.5 * u, Math.round((x2 - x1) / (6.4 * u))).forEach(([x, y], i) => bg.push(...marigold(x, y + 2.2 * u, 3.4 * u, i % 2 ? "#ff9f1c" : "#f59e0b", i % 2 ? "#e85d04" : "#e8590c")));
      }
      for (const x of [3 * u, W - 3 * u]) for (let i = 0; i < 5; i++) bg.push(...marigold(x, 11 * u + i * 6.2 * u, 2.9 * u, i % 2 ? "#ff9f1c" : "#f59e0b"));
      bg.push(...corners(W, H, b, 7 * u, 7 * u, (x, y, ix, iy) => (iy ? [...leafFan(x, y, 9 * u, "#2e7d32", 7, 0.85), ...marigold(x, y, 4 * u), ...marigold(x + (ix ? -6 : 6) * u, y - 4 * u, 3 * u, "#ff9f1c")] : [])));
      return { bg, fg: [] };
    },
  },
  {
    id: "holi", label: "Holi colours", head: "sans", layout: "badge",
    pal: { bg1: "#fffaf2", bg2: "#fde8f1", text: "#2b0f3a", accent: "#d6336c", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const cols = ["#ff2e93", "#00b8f5", "#ffd60a", "#7bd800", "#ff7a00", "#8e44ff"];
      const bg = [];
      const spots = [[0.02, 0.02, 14, 0], [0.18, 0.0, 8, 2], [0.98, 0.03, 13, 1], [0.84, 0.0, 7, 4], [0.0, 0.97, 13, 3], [0.15, 1.0, 8, 5], [1.0, 0.97, 14, 5], [0.86, 1.0, 8, 0]];
      spots.forEach(([fx, fy, R, ci], i) => bg.push(...splash(fx * W, fy * (H - b), R * u, cols[ci % cols.length], 40 + i)));
      const r = rng(9);
      for (let i = 0; i < 26; i++) bg.push(fill(circ(r() * W, r() * (H - b), (0.5 + r() * 1.4) * u), cols[i % cols.length], 0.35));
      return { bg, fg: [] };
    },
  },
  {
    id: "garba", label: "Navratri garba", head: "serif", layout: "frame",
    pal: { bg1: "#7a0c3a", bg2: "#3b0420", text: "#ffffff", accent: "#ffc107", accentText: "#3b0420" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const bg = [];
      const garba = (cx, cy, R, o = 1) => {
        const out = [];
        for (let k = 0; k < 4; k++) out.push(line(circ(cx, cy, R * (1 - k * 0.2)), "#ffc107", 0.3 * u, 0.75 * o));
        out.push(fill(ringDots(cx, cy, R * 0.9, 28, 0.55 * u), "#ffd54f", o), fill(ringDots(cx, cy, R * 0.7, 20, 0.45 * u, 0.1), "#ff7043", o));
        out.push(fill(rosette(cx, cy, R * 0.45, R * 0.22, 12, R * 0.07), "#ffc107", 0.8 * o), fill(circ(cx, cy, R * 0.22), "#ff7043", o), fill(star(cx, cy, R * 0.2, R * 0.09, 8), "#ffe082", o));
        return out;
      };
      bg.push(...garba(W / 2, -6 * u, 30 * u), ...garba(W / 2, H - b + 6 * u, 30 * u));
      for (const ix of [0, 1]) for (const iy of [0, 1]) {
        const x = ix ? W - 3 * u : 3 * u;
        const y = iy ? H - b - 12 * u : 12 * u;
        const dir = (ix ? -1 : 1) * (iy ? -1 : 1);
        bg.push(line(seg(x - 6 * u * dir, y - 8 * u, x + 6 * u * dir, y + 8 * u), "#ffc107", 1.5 * u), line(seg(x + 6 * u * dir, y - 8 * u, x - 6 * u * dir, y + 8 * u), "#ff7043", 1.5 * u));
      }
      const mirror = [];
      for (let y = 22 * u; y < H - b - 20 * u; y += 7 * u) mirror.push([1.8 * u, y], [W - 1.8 * u, y]);
      bg.push(fill(dotList(mirror, 0.7 * u), "#ffd54f", 0.8));
      return { bg, fg: [line(rectD(1 * u, 1 * u, W - 2 * u, H - b - 2 * u), "#ffc107", 0.25 * u, 0.7)] };
    },
  },
  {
    id: "kites", label: "Sankranti kites", head: "sans", layout: "tilt",
    pal: { bg1: "#bfe9ff", bg2: "#fff0c2", text: "#12304a", accent: "#e8590c", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const bg = [fill(circ(W * 0.86, 9 * u, 8 * u), "#ffb703", 0.55), fill(circ(W * 0.86, 9 * u, 5.5 * u), "#ffd23f", 0.8)];
      const kites = [[0.1, 0.1, 13, -0.4, "#e63946", "#ffd60a"], [0.34, 0.05, 10, 0.3, "#2a9d8f", "#f4a261"], [0.62, 0.1, 12, -0.15, "#7b2cbf", "#ff9e00"], [0.93, 0.3, 11, 0.5, "#d00000", "#ffffff"], [0.06, 0.42, 9, 0.35, "#1d4ed8", "#ffd60a"], [0.9, 0.62, 10, -0.5, "#ff006e", "#ffbe0b"], [0.12, 0.8, 11, -0.3, "#06d6a0", "#ef476f"]];
      kites.forEach(([fx, fy, s, a, c1, c2]) => bg.push(...kite(fx * W, fy * (H - b), s * 0.8 * u, s * u, a, c1, c2)));
      for (const [fx, fy, s] of [[0.2, 0.96, 9], [0.55, 1.0, 11], [0.88, 0.97, 8]]) bg.push(fill(ringDots(fx * W, fy * (H - b), s * u * 0.5, 5, s * u * 0.32), "#ffffff", 0.7), fill(circ(fx * W, fy * (H - b), s * u * 0.45), "#ffffff", 0.7));
      return { bg, fg: [] };
    },
  },
  {
    id: "mandala", label: "Mandala", head: "serif", layout: "hero",
    pal: { bg1: "#fdf6ec", bg2: "#f3e2cc", text: "#3a1d12", accent: "#b4531a", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const bg = [...mandala(W / 2, (H - b) / 2, Math.min(W, H) * 0.5, "#b4531a", "#0f766e", "#c9a227", 0.1)];
      bg.push(...corners(W, H, b, 5 * u, 5 * u, (x, y) => mandala(x, y, 19 * u, "#b4531a", "#0f766e", "#c9a227")));
      const dots = [];
      for (let x = 26 * u; x < W - 24 * u; x += 3 * u) dots.push([x, 1.8 * u], [x, H - b - 1.8 * u]);
      bg.push(fill(dotList(dots, 0.5 * u), "#b4531a", 0.55));
      return { bg, fg: [line(rectD(1 * u, 1 * u, W - 2 * u, H - b - 2 * u), "#c9a227", 0.2 * u, 0.7)] };
    },
  },
  {
    id: "paisley", label: "Paisley (kairi)", head: "serif", layout: "split",
    pal: { bg1: "#0d4a4f", bg2: "#062a2e", text: "#fdf3dc", accent: "#f2b84b", accentText: "#062a2e" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const bg = [];
      const r = rng(3);
      for (let y = 18 * u; y < H - b - 8 * u; y += 15 * u) for (let x = ((y / u) % 30 ? 8 : 15) * u; x < W; x += 15 * u) bg.push(...paisley(x, y, 4.2 * u, -0.5 + r() * 0.2, "#f2b84b", "#0d4a4f", 0.07));
      for (let x = 5 * u, i = 0; x < W; x += 9 * u, i++) {
        bg.push(...paisley(x, 5.5 * u, 3.4 * u, i % 2 ? 0.5 : -0.5, "#f2b84b", "#0d4a4f"));
        bg.push(...paisley(x, H - b - 5.5 * u, 3.4 * u, i % 2 ? Math.PI - 0.5 : Math.PI + 0.5, "#f2b84b", "#0d4a4f"));
      }
      bg.push(...paisley(W - 9 * u, H - b - 20 * u, 6.5 * u, Math.PI - 0.6, "#f2b84b", "#0d4a4f"), ...paisley(9 * u, H - b - 20 * u, 6.5 * u, Math.PI + 0.6, "#f2b84b", "#0d4a4f"));
      return { bg, fg: [line(rectD(1.2 * u, 1.2 * u, W - 2.4 * u, H - b - 2.4 * u), "#f2b84b", 0.25 * u, 0.8), line(rectD(10.5 * u, 10.5 * u, W - 21 * u, H - b - 21 * u), "#f2b84b", 0.12 * u, 0.25)] };
    },
  },
  {
    id: "bandhani", label: "Bandhani dots", head: "sans", layout: "strip",
    pal: { bg1: "#b3122e", bg2: "#7a0a1e", text: "#ffffff", accent: "#ffd23f", accentText: "#5a0716" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const bg = [];
      const faint = [];
      for (let y = 4 * u, j = 0; y < H - b; y += 5 * u, j++) for (let x = (j % 2 ? 2.5 : 0) * u + 1 * u; x < W; x += 5 * u) faint.push([x, y]);
      bg.push(fill(dotList(faint, 0.55 * u), "#ffffff", 0.14));
      const clusters = (x, y, s, c) => fill(dotList([[x, y - s], [x + s, y], [x, y + s], [x - s, y], [x, y]], s * 0.34), c);
      for (let x = 4 * u, i = 0; x < W; x += 7 * u, i++) {
        bg.push(clusters(x, 4 * u, 1.5 * u, i % 2 ? "#ffd23f" : "#ffffff"), clusters(x, H - b - 4 * u, 1.5 * u, i % 2 ? "#ffd23f" : "#ffffff"));
      }
      bg.push(line(`${seg(0, 8 * u, W, 8 * u)}${seg(0, H - b - 8 * u, W, H - b - 8 * u)}`, "#ffd23f", 0.3 * u, 0.7));
      bg.push(...corners(W, H, b, 9 * u, 16 * u, (x, y) => [fill(ringDots(x, y, 6.5 * u, 12, 0.8 * u), "#ffd23f"), fill(ringDots(x, y, 3.6 * u, 8, 0.65 * u), "#ffffff"), fill(circ(x, y, 1.2 * u), "#ffd23f")]));
      return { bg, fg: [] };
    },
  },
  {
    id: "blockprint", label: "Block print", head: "serif", layout: "arch",
    pal: { bg1: "#f8f1e3", bg2: "#efe3c8", text: "#1b2a4a", accent: "#1f3a7a", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const ind = "#1f3a7a";
      const vine = (y, dir) => {
        const out = [];
        let d = `M${xy(0, y)}`;
        for (let x = 0; x <= W; x += 2 * u) d += `L${xy(x, y + Math.sin(x / (4.5 * u)) * 1.5 * u * dir)}`;
        out.push(line(d, ind, 0.3 * u, 0.9));
        for (let x = 5 * u, i = 0; x < W; x += 9 * u, i++) {
          const yy = y + Math.sin(x / (4.5 * u)) * 1.5 * u * dir;
          out.push(fill(rosette(x, yy, 0.6 * u, 2.4 * u, 5, 1 * u, -Math.PI / 2), ind, 0.95), fill(circ(x, yy, 0.8 * u), "#c0392b"));
          out.push(fill(petal(x + 4.5 * u, yy + 1 * u * dir, dir > 0 ? 0.5 : -0.5, 3 * u, 1 * u), ind, 0.8));
        }
        return out;
      };
      const bg = [...vine(4.5 * u, 1), ...vine(H - b - 4.5 * u, -1)];
      const faint = [];
      for (let y = 20 * u, j = 0; y < H - b - 14 * u; y += 12 * u, j++) for (let x = (j % 2 ? 6 : 0) * u; x < W + 6 * u; x += 12 * u) faint.push(rosette(x, y, 0.4 * u, 2.2 * u, 5, 0.9 * u));
      bg.push(fill(faint.join(""), ind, 0.06));
      bg.push(line(`${seg(0, 9 * u, W, 9 * u)}${seg(0, H - b - 9 * u, W, H - b - 9 * u)}`, ind, 0.2 * u, 0.5));
      return { bg, fg: [] };
    },
  },
  {
    id: "warli", label: "Warli art", head: "sans", layout: "frame",
    pal: { bg1: "#b5532a", bg2: "#8a3b1c", text: "#fff7ea", accent: "#ffe9c7", accentText: "#6d2b12" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const c = "#ffe9c7";
      const bg = [];
      const yb = H - b - 3.5 * u;
      const count = Math.max(5, Math.round(W / (11 * u)));
      for (let i = 0; i < count; i++) bg.push(...warli(((i + 0.5) * W) / count, yb - 3.2 * u, 1.9 * u, i % 2, c));
      let ground = `M${xy(0, yb)}`;
      for (let x = 0; x <= W; x += 3 * u) ground += `L${xy(x, yb + (x / (3 * u)) % 2 * 0.6 * u)}`;
      bg.push(line(ground, c, 0.35 * u));
      // zig-zag of triangles along the top
      let zz = "";
      for (let x = 0; x < W; x += 4 * u) zz += poly([[x, 1.5 * u], [x + 2 * u, 5 * u], [x + 4 * u, 1.5 * u]]);
      bg.push(line(zz, c, 0.3 * u, 0.9));
      bg.push(line(seg(0, 7 * u, W, 7 * u), c, 0.25 * u, 0.7));
      // trees and huts in the lower corners
      const tree = (x, y, s) => [line(`${seg(x, y, x, y - 7 * s)}${seg(x, y - 3 * s, x - 2.5 * s, y - 5.5 * s)}${seg(x, y - 4 * s, x + 2.5 * s, y - 6.5 * s)}`, c, 0.3 * u), fill(dotList([[x - 2.6 * s, y - 5.8 * s], [x + 2.6 * s, y - 6.8 * s], [x, y - 7.5 * s]], 0.9 * s), c)];
      const hut = (x, y, s) => [fill(poly([[x - 3 * s, y - 3 * s], [x, y - 6 * s], [x + 3 * s, y - 3 * s]]), c), line(rectD(x - 2.2 * s, y - 3 * s, 4.4 * s, 3 * s), c, 0.3 * u)];
      bg.push(...tree(5 * u, yb - 8 * u, u * 1.1), ...hut(W - 7 * u, yb - 8 * u, u * 1.1));
      const side = [];
      for (let y = 14 * u; y < H - b - 20 * u; y += 6 * u) side.push([1.8 * u, y], [W - 1.8 * u, y]);
      bg.push(fill(dotList(side, 0.5 * u), c, 0.7));
      return { bg, fg: [] };
    },
  },
  {
    id: "madhubani", label: "Madhubani", head: "serif", layout: "hero",
    pal: { bg1: "#fff3d9", bg2: "#ffdca3", text: "#2b1a0b", accent: "#c1272d", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const red = "#c1272d";
      const bg = [line(`${rectD(1.2 * u, 1.2 * u, W - 2.4 * u, H - b - 2.4 * u)}${rectD(3.4 * u, 3.4 * u, W - 6.8 * u, H - b - 6.8 * u)}`, "#2b1a0b", 0.25 * u)];
      const diamonds = [];
      for (let x = 7 * u; x < W - 5 * u; x += 3.6 * u) diamonds.push(poly([[x, 1.9 * u], [x + 0.6 * u, 2.3 * u], [x, 2.8 * u], [x - 0.6 * u, 2.3 * u]]), poly([[x, H - b - 2.8 * u], [x + 0.6 * u, H - b - 2.3 * u], [x, H - b - 1.9 * u], [x - 0.6 * u, H - b - 2.3 * u]]));
      bg.push(fill(diamonds.join(""), red, 0.9));
      bg.push(...corners(W, H, b, 12 * u, 12 * u, (x, y, ix, iy) => [
        fill(rosette(x, y, 2 * u, 7 * u, 8, 2.2 * u), red, 0.9),
        fill(rosette(x, y, 1.8 * u, 4.8 * u, 8, 1.4 * u, -Math.PI / 2 + Math.PI / 8), "#2e7d32", 0.9),
        fill(circ(x, y, 2 * u), "#2b1a0b"),
        ...fish(x + (ix ? -11 : 11) * u, y + (iy ? -3 : 3) * u, 3.4 * u, "#2e7d32", red, ix ? -1 : 1),
      ]));
      return { bg, fg: [] };
    },
  },
  {
    id: "kolam", label: "Kolam", head: "sans", layout: "circle",
    pal: { bg1: "#1d3b2f", bg2: "#0e241b", text: "#ffffff", accent: "#ffd166", accentText: "#0e241b" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const kolam = (x0, y0, cols, rows, s, o) => {
        const pts = gridPoints(x0, y0, cols, rows, s, s);
        return [line(pts.map((p) => circ(p[0], p[1], s * 0.72)).join(""), "#ffffff", 0.3 * u, 0.85 * o), fill(dotList(pts, 0.5 * u), "#ffd166", o)];
      };
      const bg = [...kolam(W / 2 - 4 * 9 * u / 2 - 0, (H - b) / 2 - 4 * 9 * u / 2, 5, 5, 9 * u, 0.07)];
      bg.push(...corners(W, H, b, 3 * u, 3 * u, (x, y, ix, iy) => kolam(ix ? x - 3.8 * 4 * u : x, iy ? y - 3.8 * 4 * u : y, 5, 5, 3.8 * u, 1)));
      return { bg, fg: [] };
    },
  },
  {
    id: "jaali", label: "Mughal jaali", head: "serif", layout: "arch",
    pal: { bg1: "#f6efe2", bg2: "#ead9bf", text: "#3a1c10", accent: "#a8442a", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const stone = "#a8442a";
      const cut = "#f6efe2";
      const bg = [];
      const panel = (x, y, w, h) => {
        const out = [fill(rectD(x, y, w, h), stone, 0.95)];
        const s = 3.4 * u;
        let d = "";
        let dots = "";
        for (let cy = y + s / 2; cy < y + h; cy += s) for (let cx = x + s / 2; cx < x + w; cx += s) {
          d += poly([[cx, cy - s * 0.38], [cx + s * 0.38, cy], [cx, cy + s * 0.38], [cx - s * 0.38, cy]]);
          dots += circ(cx, cy, s * 0.1);
        }
        out.push(line(d, cut, 0.2 * u, 0.85), fill(dots, cut, 0.9));
        return out;
      };
      bg.push(...panel(0, 0, W, 4.4 * u), ...panel(0, H - b - 4.4 * u, W, 4.4 * u), ...panel(0, 4.4 * u, 3 * u, H - b - 8.8 * u), ...panel(W - 3 * u, 4.4 * u, 3 * u, H - b - 8.8 * u));
      const scallop = (y, dir) => {
        let d = "";
        for (let x = 1.5 * u; x < W; x += 3 * u) d += `M${xy(x - 1.5 * u, y)}a${n(1.5 * u)} ${n(1.5 * u)} 0 0 ${dir > 0 ? 0 : 1} ${n(3 * u)} 0z`;
        return fill(d, stone, 0.9);
      };
      bg.push(scallop(4.4 * u, 1), scallop(H - b - 4.4 * u, -1));
      bg.push(...corners(W, H, b, 9 * u, 9 * u, (x, y) => [fill(star(x, y, 6 * u, 3 * u, 8), stone, 0.15), fill(star(x, y, 3.4 * u, 1.7 * u, 8), stone, 0.3)]));
      return { bg, fg: [] };
    },
  },
  {
    id: "haveli", label: "Pink city haveli", head: "serif", layout: "arch",
    pal: { bg1: "#ffd9d0", bg2: "#f7b9ae", text: "#4a1522", accent: "#b3294a", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const wine = "#b3294a";
      const H2 = H - b;
      const aw = Math.min(W - 10 * u, (H2 - 12 * u) * 0.8);
      const x0 = (W - aw) / 2;
      const x1 = x0 + aw;
      const ys = H2 * 0.3;
      const top = 7 * u;
      const arch = (inset) => `M${xy(x0 + inset, H2 - 5 * u)}L${xy(x0 + inset, ys)}C${xy(x0 + inset, ys - (ys - top) * 0.45)} ${xy(W / 2 - aw * 0.1, ys - (ys - top) * 0.55 + inset)} ${xy(W / 2, top + inset)}C${xy(W / 2 + aw * 0.1, ys - (ys - top) * 0.55 + inset)} ${xy(x1 - inset, ys - (ys - top) * 0.45)} ${xy(x1 - inset, ys)}L${xy(x1 - inset, H2 - 5 * u)}`;
      const bg = [fill(rectD(0, 0, W, H2), wine, 0.14)];
      bg.push(fill(`${arch(0)}z`, "#fff2ee", 0.75));
      bg.push(line(arch(0), wine, 0.6 * u), line(arch(1.6 * u), wine, 0.25 * u, 0.7));
      let sc = "";
      for (const [px, py] of swagPoints(x0 + 3 * u, ys + 1 * u, x1 - 3 * u, ys + 1 * u, 0, 12)) sc += circ(px, py + 1 * u, 0.8 * u);
      bg.push(fill(sc, wine, 0.55));
      bg.push(fill(circ(W / 2, top - 1 * u, 1.6 * u), wine), fill(poly([[W / 2 - 1 * u, top - 1.6 * u], [W / 2, top - 5 * u], [W / 2 + 1 * u, top - 1.6 * u]]), wine));
      bg.push(...corners(W, H, b, 8 * u, 8 * u, (x, y) => [fill(star(x, y, 5 * u, 2.5 * u, 8), wine, 0.25), fill(circ(x, y, 1.3 * u), wine, 0.5)]));
      return { bg, fg: [] };
    },
  },
  {
    id: "tricolour", label: "Tricolour", head: "sans", layout: "badge",
    pal: { bg1: "#ffffff", bg2: "#f2f2f2", text: "#0b2a6b", accent: "#138808", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const navy = "#0b2a6b";
      const chakra = (cx, cy, R, c, o = 1) => {
        let spokes = "";
        for (let i = 0; i < 24; i++) spokes += seg(cx + R * 0.18 * Math.cos((i * TAU) / 24), cy + R * 0.18 * Math.sin((i * TAU) / 24), cx + R * Math.cos((i * TAU) / 24), cy + R * Math.sin((i * TAU) / 24));
        return [line(circ(cx, cy, R), c, R * 0.06, o), line(spokes, c, R * 0.03, o), fill(circ(cx, cy, R * 0.14), c, o), fill(ringDots(cx, cy, R * 0.92, 24, R * 0.05, 0.13), c, o)];
      };
      const bg = [...chakra(W / 2, (H - b) / 2, Math.min(W, H) * 0.42, navy, 0.06)];
      bg.push(fill(rectD(0, 0, W, 3 * u), "#ff9933"), fill(rectD(0, H - b - 3 * u, W, 3 * u), "#138808"));
      const flags = ["#ff9933", "#ffffff", "#138808"];
      for (const [x1, x2] of [[0, W / 2], [W / 2, W]]) {
        bg.push(line(swagD(x1, 3 * u, x2, 3 * u, 3.5 * u), navy, 0.2 * u, 0.7));
        swagPoints(x1, 3 * u, x2, 3 * u, 3.5 * u, 9).slice(0, 9).forEach(([x, y], i) => bg.push(fill(poly([[x - 1.6 * u, y], [x + 1.6 * u, y], [x, y + 4 * u]]), flags[i % 3]), line(poly([[x - 1.6 * u, y], [x + 1.6 * u, y], [x, y + 4 * u]]), navy, 0.1 * u, 0.35)));
      }
      bg.push(...chakra(W - 9 * u, H - b - 11 * u, 4.2 * u, "#ffffff"), ...chakra(9 * u, H - b - 11 * u, 0.01, "#ffffff", 0));
      return { bg, fg: [] };
    },
  },
  {
    id: "chai", label: "Chai time", head: "serif", layout: "tilt",
    pal: { bg1: "#f6e7d0", bg2: "#e9cfa6", text: "#3b2010", accent: "#b45f1e", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const bg = [];
      const r = rng(21);
      const leaves = [];
      for (let i = 0; i < 34; i++) leaves.push(petal(r() * W, r() * (H - b), r() * TAU, (2 + r() * 2) * u, 0.9 * u));
      bg.push(fill(leaves.join(""), "#6b3e1e", 0.07));
      bg.push(...chaiGlass(8 * u, 13 * u, 4.4 * u, "#ffffff", "#c4803a", "#6b3e1e"), ...kulhad(W - 9 * u, 13 * u, 4.4 * u, "#b4561d", "#f6e7d0", "#6b3e1e"));
      bg.push(...kulhad(10 * u, H - b - 12 * u, 6.4 * u, "#b4561d", "#f6e7d0", "#6b3e1e"), ...chaiGlass(W - 11 * u, H - b - 12 * u, 6.4 * u, "#ffffff", "#c4803a", "#6b3e1e"));
      bg.push(fill(ellipse(10 * u, H - b - 3.6 * u, 8 * u, 1.2 * u), "#6b3e1e", 0.25), fill(ellipse(W - 11 * u, H - b - 3.6 * u, 8 * u, 1.2 * u), "#6b3e1e", 0.25));
      const dash = [];
      for (let x = 22 * u; x < W - 22 * u; x += 3.2 * u) dash.push(seg(x, 1.6 * u, x + 1.6 * u, 1.6 * u), seg(x, H - b - 1.6 * u, x + 1.6 * u, H - b - 1.6 * u));
      bg.push(line(dash.join(""), "#b45f1e", 0.3 * u, 0.7));
      return { bg, fg: [] };
    },
  },
  {
    id: "truck", label: "Truck art", head: "sans", layout: "strip",
    pal: { bg1: "#ffd60a", bg2: "#ffb703", text: "#1a1200", accent: "#d00000", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const cols = ["#d00000", "#1d4ed8", "#2e7d32"];
      const bg = [];
      const chevrons = (y, dir) => {
        const out = [];
        const w = 5 * u;
        for (let x = 0, i = 0; x < W; x += w, i++) out.push(fill(poly([[x, y], [x + w / 2, y + 4 * u * dir], [x + w, y]]), cols[i % 3]));
        return out;
      };
      bg.push(fill(rectD(0, 0, W, 1.4 * u), "#d00000"), ...chevrons(1.4 * u, 1), fill(rectD(0, H - b - 1.4 * u, W, 1.4 * u), "#d00000"), ...chevrons(H - b - 1.4 * u, -1));
      const fl = [];
      for (let x = 4 * u; x < W; x += 8 * u) fl.push([x, 8.2 * u], [x, H - b - 8.2 * u]);
      for (const [x, y] of fl) bg.push(fill(rosette(x, y, 0.6 * u, 1.8 * u, 6, 0.8 * u), "#d00000"), fill(circ(x, y, 0.8 * u), "#1d4ed8"));
      bg.push(...corners(W, H, b, 8 * u, 18 * u, (x, y) => [fill(rosette(x, y, 2 * u, 7 * u, 8, 2.2 * u), "#d00000"), fill(rosette(x, y, 1.6 * u, 4.4 * u, 8, 1.3 * u, -Math.PI / 2 + Math.PI / 8), "#1d4ed8"), fill(circ(x, y, 2.2 * u), "#ffd60a"), fill(circ(x, y, 1 * u), "#2e7d32")]));
      const side = [];
      for (let y = 20 * u; y < H - b - 28 * u; y += 4.4 * u) side.push([1.6 * u, y], [W - 1.6 * u, y]);
      bg.push(fill(dotList(side, 0.75 * u), "#d00000", 0.9));
      return { bg, fg: [line(rectD(0.6 * u, 0.6 * u, W - 1.2 * u, H - b - 1.2 * u), "#1a1200", 0.3 * u, 0.5)] };
    },
  },
  {
    id: "torana", label: "Temple bells & torana", head: "serif", layout: "frame",
    pal: { bg1: "#fff1d0", bg2: "#ffd98a", text: "#4a1a0a", accent: "#b22222", accentText: "#ffffff" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const bg = [line(seg(0, 1.2 * u, W, 1.2 * u), "#8a6a0b", 0.4 * u)];
      const lv = [];
      const mg = [];
      for (let x = 2 * u, i = 0; x < W; x += 4 * u, i++) {
        lv.push(petal(x, 1.2 * u, Math.PI / 2 + (i % 2 ? 0.08 : -0.08), (i % 3 === 1 ? 7 : 9) * u, 1.6 * u));
        if (i % 3 === 1) mg.push(...marigold(x, 1.2 * u + 9.8 * u, 1.9 * u));
      }
      bg.push(fill(lv.join(""), "#2e7d32", 0.95), ...mg);
      bg.push(...bell(5 * u, 18 * u, 2.6 * u), ...bell(W - 5 * u, 18 * u, 2.6 * u), ...bell(12 * u, 14 * u, 1.8 * u), ...bell(W - 12 * u, 14 * u, 1.8 * u));
      bg.push(...corners(W, H, b, 6 * u, 6 * u, (x, y, ix, iy) => (iy ? [...leafFan(x, y, 8 * u, "#2e7d32", 7, 0.85), ...marigold(x, y, 3.6 * u), ...marigold(x + (ix ? -5.5 : 5.5) * u, y - 3.5 * u, 2.6 * u, "#ff9f1c")] : [])));
      return { bg, fg: [line(rectD(0.8 * u, 0.8 * u, W - 1.6 * u, H - b - 1.6 * u), "#d4a017", 0.25 * u, 0.7)] };
    },
  },
  {
    id: "lotus", label: "Lotus & peacock", head: "serif", layout: "circle",
    pal: { bg1: "#0b3a5e", bg2: "#061f36", text: "#ffffff", accent: "#f2c14e", accentText: "#061f36" },
    art(W, H, { b = 0 } = {}) {
      const u = Math.min(W, H) / 100;
      const bg = [];
      const fan = (x, y, base, flip) => [-0.5, 0, 0.5].flatMap((da, i) => feather(x, y, (i === 1 ? 8.6 : 7.4) * u, base + da * flip, "#0f766e", "#2dd4bf", "#1d4ed8", "#f2c14e"));
      bg.push(...fan(5 * u, 4 * u, Math.PI * 0.62, 1), ...fan(W - 5 * u, 4 * u, Math.PI * 1.38, -1));
      const yb = H - b - 3 * u;
      for (let k = 0; k < 3; k++) bg.push(line(ellipse(W / 2, yb, (22 + k * 10) * u, (2.4 + k * 1.2) * u), "#7dd3fc", 0.2 * u, 0.4 - k * 0.1));
      bg.push(...lotus(W / 2, yb - 1 * u, 13 * u, "#f9a8d4", "#fbcfe8"), ...lotus(W * 0.2, yb - 0.5 * u, 7 * u, "#f9a8d4", "#fbcfe8"), ...lotus(W * 0.8, yb - 0.5 * u, 7 * u, "#f9a8d4", "#fbcfe8"));
      const r = rng(5);
      for (let i = 0; i < 16; i++) bg.push(fill(star(r() * W, 18 * u + r() * (H - b - 40 * u), (0.6 + r() * 1.3) * u, 0.2 * u, 4), "#f2c14e", 0.5));
      return { bg, fg: [line(rectD(1.2 * u, 1.2 * u, W - 2.4 * u, H - b - 2.4 * u), "#f2c14e", 0.22 * u, 0.7)] };
    },
  },
];

export const INDIAN_IDS = INDIAN_DESIGNS.map((d) => d.id);
export const indianDesignById = (id) => INDIAN_DESIGNS.find((d) => d.id === id) || null;

// ── turning shapes into pictures ──
/** The art as one SVG string, `vw`×`vh` drawing space shown at `outW`×`outH`. layer: "bg" | "fg" | "all". */
export function primsToSvg(prims, vw, vh, outW = vw, outH = vh) {
  const body = prims
    .map((p) => {
      const stroke = p.s ? ` stroke="${p.s}" stroke-width="${n(p.w)}" stroke-linecap="round" stroke-linejoin="round"` : "";
      const op = p.o != null && p.o !== 1 ? ` opacity="${n(p.o * 100) / 100}"` : "";
      return `<path d="${p.d}" fill="${p.f || "none"}"${stroke}${op}/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${vw} ${vh}">${body}</svg>`;
}

/** Draw shapes on a canvas (browser). Path2D reads the same path strings the SVG uses. */
export function drawPrims(ctx, prims) {
  for (const p of prims) {
    ctx.save();
    ctx.globalAlpha *= p.o ?? 1;
    const path = new Path2D(p.d);
    if (p.f) {
      ctx.fillStyle = p.f;
      ctx.fill(path);
    }
    if (p.s) {
      ctx.strokeStyle = p.s;
      ctx.lineWidth = p.w;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke(path);
    }
    ctx.restore();
  }
}

const cache = new Map();
/** The design's art for a canvas of this size (kept, because a banner redraws often). */
export function artFor(id, W, H, opts = {}) {
  const d = indianDesignById(id);
  if (!d) return { bg: [], fg: [] };
  const key = `${id}|${Math.round(W)}|${Math.round(H)}|${opts.b || 0}`;
  let a = cache.get(key);
  if (!a) {
    a = d.art(Math.round(W), Math.round(H), { b: opts.b || 0 });
    cache.set(key, a);
    if (cache.size > 120) cache.delete(cache.keys().next().value);
  }
  return a;
}
