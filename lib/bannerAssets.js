// Browser-only helpers for the banner editor: fonts, loading photos and logos,
// checking a photo's quality, and finding a logo's main colour.

let fontPromise;
/** Load the banner font once (Latin letters; Hindi / Gujarati / emoji come from the phone's own fonts). */
export function loadBannerFont() {
  fontPromise ??= (async () => {
    try {
      const faces = [
        new FontFace("RBGeist", "url(/fonts/Geist-Regular.ttf)", { weight: "400" }),
        new FontFace("RBGeist", "url(/fonts/Geist-Bold.ttf)", { weight: "700" }),
        new FontFace("RBBebas", "url(/fonts/BebasNeue-Regular.ttf)", { weight: "400 900" }),
        new FontFace("RBPlayfair", "url(/fonts/PlayfairDisplay.ttf)", { weight: "400 900" }),
        new FontFace("RBPoppins", "url(/fonts/Poppins-ExtraBold.ttf)", { weight: "800" }),
      ];
      const loaded = await Promise.allSettled(faces.map((f) => f.load()));
      loaded.forEach((r, i) => r.status === "fulfilled" && document.fonts.add(faces[i]));
    } catch {
      // The system font is used instead.
    }
  })();
  return fontPromise;
}

/** Load an image; null if it can't be loaded. `cors` lets a canvas keep using it (otherwise saving the banner would fail). */
export function loadImage(src, { cors = false, timeout = 8000 } = {}) {
  return new Promise((resolve) => {
    const img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), timeout);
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

/** A photo chosen on the phone, shrunk to at most 2000 px (big camera photos would slow the editor down). */
export async function photoFromFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url, { timeout: 15000 });
    if (!img) throw new Error("That file isn’t a photo we can read");
    const max = 2000;
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * s);
    canvas.height = Math.round(img.naturalHeight * s);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.originalSize = [img.naturalWidth, img.naturalHeight];
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Plain-words problems with a photo: too small, too dark, too bright, blurry. */
export function photoIssues(img) {
  const [ow, oh] = img.originalSize || [img.naturalWidth || img.width, img.naturalHeight || img.height];
  const issues = [];
  if (Math.min(ow, oh) < 600) issues.push({ id: "small", text: "This photo is small, so it may look blurry on the banner. A bigger photo will look sharper." });
  const S = 128;
  const c = document.createElement("canvas");
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const s = S / Math.max(iw, ih);
  c.width = Math.max(8, Math.round(iw * s));
  c.height = Math.max(8, Math.round(ih * s));
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  const n = c.width * c.height;
  const gray = new Float32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    sum += gray[i];
  }
  const avg = sum / n;
  if (avg < 70) issues.push({ id: "dark", text: "This photo is dark. Try “Brighten”, or take it in better light." });
  else if (avg > 238) issues.push({ id: "bright", text: "This photo is very bright and may look washed out." });
  // Sharpness: variance of the Laplacian (low = blurry).
  let mean = 0;
  let m2 = 0;
  let cnt = 0;
  for (let y = 1; y < c.height - 1; y++) {
    for (let x = 1; x < c.width - 1; x++) {
      const i = y * c.width + x;
      const lap = gray[i - 1] + gray[i + 1] + gray[i - c.width] + gray[i + c.width] - 4 * gray[i];
      cnt++;
      const d = lap - mean;
      mean += d / cnt;
      m2 += d * (lap - mean);
    }
  }
  if (cnt > 0 && m2 / cnt < 30) issues.push({ id: "blur", text: "This photo looks blurry. For the best banner, hold the phone steady and tap to focus." });
  return { issues, dark: avg < 90 };
}

/** The main colour of a logo (ignores white, black and grey), as "#rrggbb", or null. */
export function dominantColor(img) {
  const S = 40;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  try {
    ctx.drawImage(img, 0, 0, S, S);
    const { data } = ctx.getImageData(0, 0, S, S);
    const buckets = new Map();
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
      if (a < 128) continue;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (min > 235 || max < 35 || max - min < 28) continue;
      const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
      const e = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0, sat: 0 };
      e.n++;
      e.r += r;
      e.g += g;
      e.b += b;
      e.sat += (max - min) / max;
      buckets.set(key, e);
    }
    let best = null;
    for (const e of buckets.values()) if (!best || e.n * (e.sat / e.n + 0.3) > best.n * (best.sat / best.n + 0.3)) best = e;
    if (!best) return null;
    const h = (v) => Math.round(v / best.n).toString(16).padStart(2, "0");
    return `#${h(best.r)}${h(best.g)}${h(best.b)}`;
  } catch {
    return null; // a logo from another site without permission can't be read
  }
}
