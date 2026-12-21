// Offer banner choices (sizes, layouts, colours, business styles). Plain data
// and small helpers, safe in the browser.

export const SIZES = {
  story: { w: 1080, h: 1920, label: "Story / Status" },
  square: { w: 1080, h: 1080, label: "Post (square)" },
  wide: { w: 1920, h: 1080, label: "Wide banner" },
};

export const LAYOUTS = [
  { id: "hero", label: "Classic" },
  { id: "full", label: "Full photo" },
  { id: "circle", label: "Round" },
  { id: "split", label: "Split" },
  { id: "badge", label: "Big offer" },
  { id: "frame", label: "Frame" },
  { id: "ticket", label: "Coupon" },
  { id: "podium", label: "Podium" },
  { id: "slab", label: "3D card" },
  { id: "coin", label: "Coin" },
  { id: "cube", label: "Cube" },
  { id: "glass", label: "Frosted" },
  { id: "arch", label: "Arch" },
  { id: "strip", label: "Marquee" },
  { id: "brutal", label: "Boxed" },
  { id: "mag", label: "Magazine" },
  { id: "tilt", label: "Tilted card" },
  { id: "type", label: "Text only" },
];

// bg1 → bg2 is the background gradient; text sits on it; accent is the badge / button colour.
export const PALETTES = [
  { id: "sun", label: "Sunshine", bg1: "#fff3d6", bg2: "#ffd88a", text: "#2b1a00", accent: "#e8590c", accentText: "#ffffff" },
  { id: "tomato", label: "Tomato", bg1: "#e8404d", bg2: "#b3162a", text: "#ffffff", accent: "#ffd23f", accentText: "#3b0a0a" },
  { id: "rose", label: "Rose", bg1: "#ffe4ec", bg2: "#ffb3c7", text: "#3d0a1e", accent: "#d6336c", accentText: "#ffffff" },
  { id: "teal", label: "Fresh teal", bg1: "#e6fffa", bg2: "#8de0cf", text: "#04332c", accent: "#0b7a6b", accentText: "#ffffff" },
  { id: "violet", label: "Violet", bg1: "#6a2fb8", bg2: "#3a1670", text: "#ffffff", accent: "#ffc53d", accentText: "#2b1055" },
  { id: "royal", label: "Royal blue", bg1: "#2a52c9", bg2: "#0f2468", text: "#ffffff", accent: "#ffcf33", accentText: "#0f2468" },
  { id: "forest", label: "Forest", bg1: "#1b6b3a", bg2: "#0b3320", text: "#ffffff", accent: "#f7c948", accentText: "#0b3320" },
  { id: "night", label: "Night", bg1: "#2a2a31", bg2: "#0b0b0e", text: "#ffffff", accent: "#ff7a1a", accentText: "#ffffff" },
];

// One look per kind of business: its default colours, wording and decoration.
export const CATEGORIES = [
  { id: "food", art: "🍕", label: "Food & drinks", emoji: "🍽️", decor: ["🍕", "🍔", "🍰", "☕", "🍜", "🍩"], palette: "tomato", cta: "Order now", badge: "20% OFF" },
  { id: "beauty", art: "💇", label: "Salon & beauty", emoji: "💇", decor: ["✂️", "💅", "💄", "✨", "🌸", "💆"], palette: "rose", cta: "Book your slot", badge: "FLAT 25% OFF" },
  { id: "health", art: "🏥", label: "Clinic & health", emoji: "🩺", decor: ["🩺", "💊", "🦷", "💚", "🏥", "➕"], palette: "teal", cta: "Book a check-up", badge: "FREE CHECK-UP" },
  { id: "fitness", art: "💪", label: "Gym & fitness", emoji: "💪", decor: ["💪", "🏋️", "🧘", "🔥", "🏃", "⚡"], palette: "night", cta: "Join today", badge: "1 MONTH FREE" },
  { id: "shop", art: "🛍️", label: "Shop & retail", emoji: "🛍️", decor: ["🛍️", "👗", "👟", "🎁", "💎", "🏷️"], palette: "violet", cta: "Visit us today", badge: "UP TO 40% OFF" },
  { id: "education", art: "🎓", label: "Coaching & classes", emoji: "📚", decor: ["📚", "✏️", "🎓", "💡", "🧠", "📝"], palette: "royal", cta: "Enrol now", badge: "FREE DEMO CLASS" },
  { id: "services", art: "🚗", label: "Repairs & services", emoji: "🔧", decor: ["🔧", "🚗", "🧰", "⚡", "🛠️", "🔩"], palette: "forest", cta: "Call now", badge: "10% OFF" },
  { id: "general", art: "🎉", label: "General", emoji: "✨", decor: ["🎉", "✨", "🎁", "⭐", "🎈", "💥"], palette: "sun", cta: "Visit us today", badge: "SPECIAL OFFER" },
];

export const categoryById = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1];
export const paletteById = (id) => PALETTES.find((p) => p.id === id) || PALETTES[0];

// ── colour helpers ──
const toRgb = (hex) => {
  const h = String(hex).replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (rgb) => `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
export const luminance = (hex) => {
  const [r, g, b] = toRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};
/** amt −1…0 darkens, 0…1 lightens. */
export const shade = (hex, amt) => toHex(toRgb(hex).map((v) => (amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
export const withAlpha = (hex, a) => {
  const [r, g, b] = toRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};

/** A full palette built from one colour (the owner's logo colour or a picked colour). */
export function makePalette(base, label = "Your colour") {
  const light = luminance(base) > 0.62;
  const bg1 = light ? base : shade(base, 0.04);
  const bg2 = shade(base, light ? -0.18 : -0.45);
  const accent = light ? shade(base, -0.5) : luminance(base) < 0.28 ? "#ffd23f" : "#ffffff";
  return {
    id: "custom",
    label,
    bg1,
    bg2,
    text: light ? "#1c1917" : "#ffffff",
    accent,
    accentText: luminance(accent) > 0.55 ? "#1c1917" : "#ffffff",
  };
}

/** A sensible badge from the offer text ("20% off…" → "20% OFF"), else the business default. */
export function suggestBadge(text, fallback) {
  const t = String(text || "");
  const pct = t.match(/(\d{1,2})\s?%/);
  if (pct) return `${pct[1]}% OFF`;
  if (/buy\s*1[^a-z]{0,6}get\s*1/i.test(t)) return "BUY 1 GET 1";
  const rs = t.match(/(?:₹|rs\.?\s?)(\d{1,6})/i);
  if (rs) return `₹${rs[1]}`;
  if (/\bfree\b/i.test(t)) return "FREE";
  return fallback;
}


import { INDIAN_DESIGNS } from "./indianArt.js";

// ── ready-made templates ──
// Each is a complete style: a layout, a look (background, sticker, fonts, button) and its own colours.
// They work for any kind of business.
const pal = (label, bg1, bg2, text, accent, accentText) => ({ id: "tpl", label, bg1, bg2, text, accent, accentText });

export const TEMPLATES = [
  // ── fresh layouts and looks ──
  { id: "box-yellow", label: "Boxed Yellow", layout: "brutal", look: "brutal", palette: pal("Boxed Yellow", "#ffe14d", "#ffc400", "#15110d", "#ff3d71", "#ffffff") },
  { id: "box-mint", label: "Boxed Mint", layout: "brutal", look: "brutal", palette: pal("Boxed Mint", "#b9f6df", "#8be8c8", "#15110d", "#ff5a36", "#ffffff") },
  { id: "box-lilac", label: "Boxed Lilac", layout: "brutal", look: "brutal", palette: pal("Boxed Lilac", "#d4c2ff", "#b9a0ff", "#15110d", "#ffe14d", "#15110d") },
  { id: "box-pink", label: "Boxed Pink", layout: "brutal", look: "brutal", palette: pal("Boxed Pink", "#ffc2dd", "#ff9ec8", "#15110d", "#2563eb", "#ffffff") },
  { id: "box-sky", label: "Boxed Sky", layout: "brutal", look: "brutal", palette: pal("Boxed Sky", "#bfe6ff", "#8fd0ff", "#15110d", "#ff7a1a", "#15110d") },
  { id: "box-orange", label: "Boxed Orange", layout: "brutal", look: "brutal", palette: pal("Boxed Orange", "#ffb36b", "#ff9a3c", "#15110d", "#15110d", "#ffffff") },
  { id: "comic-red", label: "Comic Red", layout: "tilt", look: "halftone", palette: pal("Comic Red", "#ff4d4d", "#d90429", "#ffffff", "#ffe14d", "#1a1200") },
  { id: "comic-yellow", label: "Comic Yellow", layout: "arch", look: "halftone", palette: pal("Comic Yellow", "#ffe14d", "#ffbe0b", "#15110d", "#e5383b", "#ffffff") },
  { id: "comic-cyan", label: "Comic Cyan", layout: "strip", look: "halftone", palette: pal("Comic Cyan", "#3ddcff", "#0aa6d6", "#06222b", "#ffe14d", "#15110d") },
  { id: "comic-magenta", label: "Comic Magenta", layout: "mag", look: "halftone", palette: pal("Comic Magenta", "#ff5cc8", "#c9187f", "#ffffff", "#ffe14d", "#15110d") },
  { id: "kraft-classic", label: "Kraft Classic", layout: "arch", look: "kraft", palette: pal("Kraft Classic", "#e6cba0", "#d2ab76", "#2b1a0b", "#b5532a", "#ffffff") },
  { id: "kraft-green", label: "Kraft Green", layout: "tilt", look: "kraft", palette: pal("Kraft Green", "#e6cba0", "#d2ab76", "#2b1a0b", "#3f7d4e", "#ffffff") },
  { id: "kraft-navy", label: "Kraft Navy", layout: "strip", look: "kraft", palette: pal("Kraft Navy", "#e6cba0", "#d2ab76", "#2b1a0b", "#1f3a6b", "#ffffff") },
  { id: "kraft-red", label: "Kraft Red", layout: "hero", look: "kraft", palette: pal("Kraft Red", "#e6cba0", "#d2ab76", "#2b1a0b", "#c1272d", "#ffffff") },
  { id: "chalk-gold", label: "Chalk Gold", layout: "arch", look: "chalk", palette: pal("Chalk Gold", "#2f3d38", "#1c2622", "#f5f1e6", "#ffd23f", "#1c1917") },
  { id: "chalk-pink", label: "Chalk Pink", layout: "strip", look: "chalk", palette: pal("Chalk Pink", "#2f3d38", "#1c2622", "#f5f1e6", "#ff8fb8", "#1c1917") },
  { id: "chalk-sky", label: "Chalk Sky", layout: "hero", look: "chalk", palette: pal("Chalk Sky", "#2f3d38", "#1c2622", "#f5f1e6", "#7dd3fc", "#1c1917") },
  { id: "chalk-orange", label: "Chalk Orange", layout: "mag", look: "chalk", palette: pal("Chalk Orange", "#2f3d38", "#1c2622", "#f5f1e6", "#ffa94d", "#1c1917") },
  { id: "blueprint-blue", label: "Blueprint Blue", layout: "strip", look: "blueprint", palette: pal("Blueprint Blue", "#0b3d91", "#061f4d", "#ffffff", "#ffd60a", "#0b1f5c") },
  { id: "blueprint-mint", label: "Blueprint Mint", layout: "arch", look: "blueprint", palette: pal("Blueprint Mint", "#053b36", "#021f1c", "#eafff9", "#5eead4", "#03231f") },
  { id: "blueprint-ink", label: "Blueprint Ink", layout: "tilt", look: "blueprint", palette: pal("Blueprint Ink", "#1b1b2f", "#0f0f1c", "#ffffff", "#ff7a1a", "#ffffff") },
  { id: "bokeh-gold", label: "Bokeh Gold", layout: "mag", look: "bokeh", palette: pal("Bokeh Gold", "#1a1305", "#0b0803", "#ffffff", "#f5c542", "#1a1305") },
  { id: "bokeh-rose", label: "Bokeh Rose", layout: "arch", look: "bokeh", palette: pal("Bokeh Rose", "#2b0a1c", "#14040d", "#ffffff", "#ff6fa5", "#2b0a1c") },
  { id: "bokeh-blue", label: "Bokeh Blue", layout: "tilt", look: "bokeh", palette: pal("Bokeh Blue", "#071a3a", "#030d1f", "#ffffff", "#4cc9f0", "#04222e") },
  { id: "bokeh-green", label: "Bokeh Green", layout: "split", look: "bokeh", palette: pal("Bokeh Green", "#06261a", "#03130d", "#ffffff", "#5cd68a", "#04221a") },
  { id: "party-pink", label: "Party Pink", layout: "frame", look: "party", palette: pal("Party Pink", "#2a0a3a", "#14041f", "#ffffff", "#ff4fa3", "#ffffff") },
  { id: "party-blue", label: "Party Blue", layout: "tilt", look: "party", palette: pal("Party Blue", "#0a1f4a", "#050e26", "#ffffff", "#4cc9f0", "#04222e") },
  { id: "party-gold", label: "Party Gold", layout: "circle", look: "party", palette: pal("Party Gold", "#2b1a05", "#150c02", "#ffffff", "#ffc933", "#2b1a05") },
  { id: "party-green", label: "Party Green", layout: "arch", look: "party", palette: pal("Party Green", "#062a1c", "#03140e", "#ffffff", "#7ae582", "#062a1c") },
  { id: "retro-orange", label: "Retro Orange", layout: "hero", look: "stripes", palette: pal("Retro Orange", "#ffe8c2", "#ffd08a", "#3b1d00", "#e4572e", "#ffffff") },
  { id: "retro-teal", label: "Retro Teal", layout: "tilt", look: "stripes", palette: pal("Retro Teal", "#d7f5ef", "#9fe3d6", "#0b3b36", "#ef476f", "#ffffff") },
  { id: "retro-brown", label: "Retro Brown", layout: "arch", look: "stripes", palette: pal("Retro Brown", "#f6e2c4", "#e8c597", "#3a2210", "#bc4b27", "#ffffff") },
  { id: "topo-forest", label: "Topo Forest", layout: "arch", look: "topo", palette: pal("Topo Forest", "#eef3e6", "#d6e2c6", "#1f3a26", "#2d6a4f", "#ffffff") },
  { id: "topo-sky", label: "Topo Sky", layout: "strip", look: "topo", palette: pal("Topo Sky", "#e8f3fb", "#c9e2f4", "#12304a", "#1d6fb8", "#ffffff") },
  { id: "topo-clay", label: "Topo Clay", layout: "mag", look: "topo", palette: pal("Topo Clay", "#f8ece2", "#efd6c1", "#3a1f12", "#c4572b", "#ffffff") },
  { id: "topo-sand", label: "Topo Sand", layout: "tilt", look: "topo", palette: pal("Topo Sand", "#f6efe0", "#ead9b8", "#2b2114", "#8a5a2b", "#ffffff") },
  { id: "ivory-arch", label: "Ivory Arch", layout: "arch", look: "elegant", palette: pal("Ivory Arch", "#fbf3ea", "#efdcc9", "#3b2417", "#b76e79", "#ffffff") },
  { id: "navy-cover", label: "Navy Cover", layout: "mag", look: "elegant", palette: pal("Navy Cover", "#14213d", "#0a1020", "#f5ecd7", "#d4af37", "#14213d") },
  { id: "pastel-arch", label: "Pastel Arch", layout: "arch", look: "pastel", palette: pal("Pastel Arch", "#f1e8ff", "#d9c6ff", "#2e1a54", "#7c4dff", "#ffffff") },
  { id: "bold-marquee", label: "Bold Marquee", layout: "strip", look: "bold", palette: pal("Bold Marquee", "#e63946", "#9d0208", "#ffffff", "#ffd60a", "#1a1200") },
  { id: "neon-marquee", label: "Neon Marquee", layout: "strip", look: "neon", palette: pal("Neon Marquee", "#1a0933", "#0a0418", "#ffffff", "#ff2e93", "#ffffff") },
  { id: "neon-cover", label: "Neon Cover", layout: "mag", look: "neon", palette: pal("Neon Cover", "#04141f", "#021019", "#eaffff", "#00e5ff", "#00222a") },
  { id: "street-cover", label: "Street Cover", layout: "mag", look: "street", palette: pal("Street Cover", "#1a1a1a", "#0a0a0a", "#ffffff", "#ffd60a", "#111111") },
  { id: "editorial-cover", label: "Paper Cover", layout: "mag", look: "editorial", palette: pal("Paper Cover", "#f2efe9", "#e8e4dc", "#111111", "#e63946", "#ffffff") },
  { id: "vintage-arch", label: "Vintage Arch", layout: "arch", look: "vintage", palette: pal("Vintage Arch", "#f5ead3", "#ead9b6", "#14285c", "#c1272d", "#ffffff") },
  { id: "zen-arch", label: "Zen Arch", layout: "arch", look: "zen", palette: pal("Zen Arch", "#f6f1e7", "#ece3d1", "#2a2118", "#c1121f", "#ffffff") },
  { id: "deco-arch", label: "Deco Arch", layout: "arch", look: "deco", palette: pal("Deco Arch", "#0d0d0f", "#1a1a1f", "#f6ead0", "#d4af37", "#0d0d0f") },
  { id: "synth-arch", label: "Retro Arch", layout: "arch", look: "synth", palette: pal("Retro Arch", "#12062b", "#1e0b4a", "#ffffff", "#ff2e93", "#ffffff") },
  { id: "aurora-cover", label: "Aurora Cover", layout: "mag", look: "aurora", palette: pal("Aurora Cover", "#1b1038", "#2a1060", "#ffffff", "#ff7ad9", "#2a0a2e") },
  { id: "y2k-card", label: "Y2K Card", layout: "tilt", look: "y2k", palette: pal("Y2K Card", "#ffd6f5", "#b5e8ff", "#3a0a4a", "#ff4fd8", "#ffffff") },
  { id: "pop-card", label: "Pop Card", layout: "tilt", look: "pop", palette: pal("Pop Card", "#ffe14d", "#ffc400", "#15110d", "#ff3d71", "#ffffff") },
  { id: "pop-boxed", label: "Pop Boxed", layout: "brutal", look: "pop", palette: pal("Pop Boxed", "#ff7eb6", "#ff4d9e", "#15110d", "#ffe14d", "#15110d") },
  { id: "memphis-card", label: "Memphis Card", layout: "tilt", look: "memphis", palette: pal("Memphis Card", "#7ff0c9", "#3fd9a8", "#0b2b22", "#ff5a36", "#ffffff") },
  { id: "sun-marquee", label: "Sun Marquee", layout: "strip", look: "sun", palette: pal("Sun Marquee", "#ffd23f", "#ff9b21", "#2b1000", "#d90429", "#ffffff") },
  { id: "waves-card", label: "Waves Card", layout: "tilt", look: "waves", palette: pal("Waves Card", "#e0f2ff", "#a5d8ff", "#0b2a4a", "#1971c2", "#ffffff") },
  { id: "red-hot", label: "Red Hot", layout: "hero", look: "bold", palette: pal("Red Hot", "#e63946", "#9d0208", "#ffffff", "#ffd60a", "#1a1200") },
  { id: "yellow-punch", label: "Yellow Punch", layout: "split", look: "bold", palette: pal("Yellow Punch", "#ffd60a", "#ff9f1c", "#1a1200", "#d00000", "#ffffff") },
  { id: "blue-blast", label: "Blue Blast", layout: "badge", look: "bold", palette: pal("Blue Blast", "#1d4ed8", "#0b1f5c", "#ffffff", "#ffd60a", "#0b1f5c") },
  { id: "rose-gold", label: "Rose Gold", layout: "circle", look: "elegant", palette: pal("Rose Gold", "#fff1ec", "#f4c7b8", "#3b1f1a", "#b76e79", "#ffffff") },
  { id: "midnight-gold", label: "Midnight Gold", layout: "frame", look: "elegant", palette: pal("Midnight Gold", "#14213d", "#0a1020", "#f5ecd7", "#d4af37", "#14213d") },
  { id: "emerald-luxe", label: "Emerald Luxe", layout: "split", look: "elegant", palette: pal("Emerald Luxe", "#0f3d2e", "#082419", "#f3ecd2", "#c9a227", "#082419") },
  { id: "neon-pink", label: "Neon Pink", layout: "full", look: "neon", palette: pal("Neon Pink", "#1a0933", "#0a0418", "#ffffff", "#ff2e93", "#ffffff") },
  { id: "cyber-cyan", label: "Cyber Cyan", layout: "circle", look: "neon", palette: pal("Cyber Cyan", "#04141f", "#021019", "#eaffff", "#00e5ff", "#00222a") },
  { id: "lime-night", label: "Lime Night", layout: "badge", look: "neon", palette: pal("Lime Night", "#0f1a0a", "#070d05", "#f4ffe0", "#b6ff3b", "#0f1a0a") },
  { id: "peach-cream", label: "Peach Cream", layout: "hero", look: "pastel", palette: pal("Peach Cream", "#fff0e6", "#ffd6c2", "#4a2a1a", "#ff7a59", "#ffffff") },
  { id: "mint-fresh", label: "Mint Fresh", layout: "circle", look: "pastel", palette: pal("Mint Fresh", "#e6fbf3", "#bff0de", "#0e3b2e", "#12a37f", "#ffffff") },
  { id: "lilac-dream", label: "Lilac Dream", layout: "frame", look: "pastel", palette: pal("Lilac Dream", "#f1e8ff", "#d9c6ff", "#2e1a54", "#7c4dff", "#ffffff") },
  { id: "pop-yellow", label: "Pop Yellow", layout: "hero", look: "pop", palette: pal("Pop Yellow", "#ffe14d", "#ffc400", "#15110d", "#ff3d71", "#ffffff") },
  { id: "pop-pink", label: "Pop Pink", layout: "split", look: "pop", palette: pal("Pop Pink", "#ff7eb6", "#ff4d9e", "#15110d", "#ffe14d", "#15110d") },
  { id: "pop-blue", label: "Pop Blue", layout: "frame", look: "pop", palette: pal("Pop Blue", "#6ec6ff", "#2f9bff", "#0b1a2b", "#ff5a36", "#ffffff") },
  { id: "clean-white", label: "Clean White", layout: "hero", look: "minimal", palette: pal("Clean White", "#fafaf9", "#f0efec", "#1c1917", "#e8590c", "#ffffff") },
  { id: "soft-grey", label: "Soft Grey", layout: "split", look: "minimal", palette: pal("Soft Grey", "#f4f4f5", "#e4e4e7", "#18181b", "#2563eb", "#ffffff") },
  { id: "warm-sand", label: "Warm Sand", layout: "type", look: "minimal", palette: pal("Warm Sand", "#f6efe4", "#eadfca", "#2b2114", "#8a5a2b", "#ffffff") },
  { id: "glass-dusk", label: "Glass Dusk", layout: "glass", look: "glass", palette: pal("Glass Dusk", "#5b2a86", "#1c1040", "#ffffff", "#ff9ecd", "#2b1055") },
  { id: "glass-ocean", label: "Glass Ocean", layout: "glass", look: "glass", palette: pal("Glass Ocean", "#0f4c81", "#06223f", "#ffffff", "#5eead4", "#04221f") },
  { id: "glass-ember", label: "Glass Ember", layout: "glass", look: "glass", palette: pal("Glass Ember", "#7a1f1f", "#2a0a0a", "#ffffff", "#ffb347", "#2a0a0a") },
  { id: "sun-rays", label: "Sun Rays", layout: "badge", look: "sun", palette: pal("Sun Rays", "#ffd23f", "#ff9b21", "#2b1000", "#d90429", "#ffffff") },
  { id: "retro-red", label: "Retro Red", layout: "type", look: "sun", palette: pal("Retro Red", "#ff4d4d", "#c1121f", "#ffffff", "#ffe066", "#3a2a00") },
  { id: "teal-pop", label: "Teal Pop", layout: "circle", look: "sun", palette: pal("Teal Pop", "#2ec4b6", "#118a7e", "#ffffff", "#ffd166", "#3a2a00") },
  { id: "aurora-violet", label: "Aurora Violet", layout: "hero", look: "aurora", palette: pal("Aurora Violet", "#1b1038", "#2a1060", "#ffffff", "#ff7ad9", "#2a0a2e") },
  { id: "aurora-ocean", label: "Aurora Ocean", layout: "circle", look: "aurora", palette: pal("Aurora Ocean", "#061a3a", "#0a3a5c", "#ffffff", "#3de0ff", "#04222e") },
  { id: "aurora-sunset", label: "Aurora Sunset", layout: "split", look: "aurora", palette: pal("Aurora Sunset", "#2b0a2e", "#5a1236", "#ffffff", "#ffb36b", "#2b0a14") },
  { id: "memphis-sun", label: "Memphis Sun", layout: "frame", look: "memphis", palette: pal("Memphis Sun", "#ffd23f", "#ffb703", "#15110d", "#ff3d71", "#ffffff") },
  { id: "memphis-mint", label: "Memphis Mint", layout: "hero", look: "memphis", palette: pal("Memphis Mint", "#7ff0c9", "#3fd9a8", "#0b2b22", "#ff5a36", "#ffffff") },
  { id: "memphis-lilac", label: "Memphis Lilac", layout: "badge", look: "memphis", palette: pal("Memphis Lilac", "#b79bff", "#8b6dff", "#15110d", "#ffe14d", "#15110d") },
  { id: "deco-gold", label: "Deco Gold", layout: "hero", look: "deco", palette: pal("Deco Gold", "#0d0d0f", "#1a1a1f", "#f6ead0", "#d4af37", "#0d0d0f") },
  { id: "deco-emerald", label: "Deco Emerald", layout: "circle", look: "deco", palette: pal("Deco Emerald", "#06281f", "#03140f", "#f1ead0", "#e2c15b", "#03140f") },
  { id: "deco-ruby", label: "Deco Ruby", layout: "split", look: "deco", palette: pal("Deco Ruby", "#3a0612", "#1e030a", "#f8e8d0", "#d9a441", "#1e030a") },
  { id: "waves-blue", label: "Waves Blue", layout: "hero", look: "waves", palette: pal("Waves Blue", "#e0f2ff", "#a5d8ff", "#0b2a4a", "#1971c2", "#ffffff") },
  { id: "waves-coral", label: "Waves Coral", layout: "split", look: "waves", palette: pal("Waves Coral", "#fff0ee", "#ffc9c0", "#4a1a14", "#f0524b", "#ffffff") },
  { id: "waves-green", label: "Waves Green", layout: "frame", look: "waves", palette: pal("Waves Green", "#e7f9e7", "#b6ebb6", "#12361a", "#2f9e44", "#ffffff") },
  { id: "synth-night", label: "Retro Night", layout: "badge", look: "synth", palette: pal("Retro Night", "#12062b", "#1e0b4a", "#ffffff", "#ff2e93", "#ffffff") },
  { id: "synth-miami", label: "Retro Miami", layout: "circle", look: "synth", palette: pal("Retro Miami", "#0a1a3f", "#1d0b4a", "#ffffff", "#00e5ff", "#00222a") },
  { id: "synth-dusk", label: "Retro Dusk", layout: "hero", look: "synth", palette: pal("Retro Dusk", "#240046", "#5a189a", "#ffffff", "#ff9e00", "#240046") },
  { id: "editorial-paper", label: "Paper", layout: "hero", look: "editorial", palette: pal("Paper", "#f2efe9", "#e8e4dc", "#111111", "#e63946", "#ffffff") },
  { id: "editorial-grey", label: "Grey", layout: "split", look: "editorial", palette: pal("Grey", "#ececec", "#dcdcdc", "#0a0a0a", "#1d4ed8", "#ffffff") },
  { id: "zen-paper", label: "Zen Red", layout: "circle", look: "zen", palette: pal("Zen Red", "#f6f1e7", "#ece3d1", "#2a2118", "#c1121f", "#ffffff") },
  { id: "zen-indigo", label: "Zen Indigo", layout: "hero", look: "zen", palette: pal("Zen Indigo", "#eef0f3", "#dfe3ea", "#1b2a49", "#3a5a98", "#ffffff") },
  { id: "soft-cream", label: "Soft Cream", layout: "hero", look: "soft", palette: pal("Soft Cream", "#f7efe6", "#efe0cf", "#4a3426", "#c98f6a", "#ffffff") },
  { id: "soft-sage", label: "Soft Sage", layout: "frame", look: "soft", palette: pal("Soft Sage", "#eef3e8", "#dce7d2", "#2f3d2a", "#7a9a6a", "#ffffff") },
  { id: "y2k-bubble", label: "Y2K Bubble", layout: "circle", look: "y2k", palette: pal("Y2K Bubble", "#ffd6f5", "#b5e8ff", "#3a0a4a", "#ff4fd8", "#ffffff") },
  { id: "y2k-chrome", label: "Y2K Chrome", layout: "badge", look: "y2k", palette: pal("Y2K Chrome", "#c7b6ff", "#8fe3ff", "#1a0a3a", "#ff3d9a", "#ffffff") },
  { id: "street-yellow", label: "Street Yellow", layout: "full", look: "street", palette: pal("Street Yellow", "#1a1a1a", "#0a0a0a", "#ffffff", "#ffd60a", "#111111") },
  { id: "street-red", label: "Street Red", layout: "hero", look: "street", palette: pal("Street Red", "#1c1c1c", "#0b0b0b", "#ffffff", "#ff3b30", "#ffffff") },
  { id: "vintage-navy", label: "Vintage Navy", layout: "hero", look: "vintage", palette: pal("Vintage Navy", "#f5ead3", "#ead9b6", "#14285c", "#c1272d", "#ffffff") },
  { id: "vintage-green", label: "Vintage Green", layout: "frame", look: "vintage", palette: pal("Vintage Green", "#f2ecd8", "#e3d9b8", "#1f4a33", "#b5532a", "#ffffff") },
  { id: "bauhaus-warm", label: "Bauhaus Warm", layout: "split", look: "bauhaus", palette: pal("Bauhaus Warm", "#f4e3c6", "#ecd2a6", "#2b1d12", "#d1495b", "#ffffff") },
  { id: "bauhaus-cool", label: "Bauhaus Cool", layout: "hero", look: "bauhaus", palette: pal("Bauhaus Cool", "#e8efe9", "#cfe0d4", "#123524", "#e09f3e", "#1a1000") },
  { id: "d3-podium", label: "Royal Podium", layout: "podium", look: "d3", palette: pal("Royal Podium", "#3b2bd6", "#1a0f6b", "#ffffff", "#ffd23f", "#3a2a00") },
  { id: "d3-slab", label: "Sunset Slab", layout: "slab", look: "d3", palette: pal("Sunset Slab", "#ff6a3d", "#b3123b", "#ffffff", "#ffe14d", "#3a2400") },
  { id: "d3-cube", label: "Pink Cube", layout: "cube", look: "d3", palette: pal("Pink Cube", "#ff4fa3", "#8e1457", "#ffffff", "#ffe14d", "#3a2400") },
  { id: "d3-coin", label: "Teal Coin", layout: "coin", look: "d3", palette: pal("Teal Coin", "#12b5a6", "#075a63", "#ffffff", "#ffd23f", "#3a2a00") },
  { id: "d3-orbit", label: "Green Orbit", layout: "circle", look: "d3", palette: pal("Green Orbit", "#28c76f", "#0b6b3a", "#ffffff", "#ffd23f", "#3a2a00") },
  { id: "d3-gold", label: "Gold Coin", layout: "coin", look: "gold3d", palette: pal("Gold Coin", "#24242b", "#07070a", "#ffffff", "#d4af37", "#14100a") },
  // ── Indian designs (free for everyone; drawn in lib/indianArt.js, which the QR poster also uses) ──
  ...INDIAN_DESIGNS.map((d) => ({ id: `in-${d.id}`, label: d.label, layout: d.layout, look: `in-${d.id}`, palette: pal(d.label, d.pal.bg1, d.pal.bg2, d.pal.text, d.pal.accent, d.pal.accentText) })),
];

// ── premium packs (a paid add-on, switched on per shop; the standard templates above, Indian designs included, stay free) ──
// Same layouts and looks, with colours and combinations made for a particular feel.
export const PACK_TEMPLATES = [
  // Luxury: black, gold, marble
  { pack: "luxury", id: "lux-onyx-gold", label: "Onyx Gold", layout: "hero", look: "deco", palette: pal("Onyx Gold", "#0b0b0d", "#17171c", "#f4e7c5", "#c9a24a", "#0b0b0d") },
  { pack: "luxury", id: "lux-champagne", label: "Champagne", layout: "arch", look: "elegant", palette: pal("Champagne", "#f7efe1", "#e6d3b0", "#2a2014", "#a47a2a", "#ffffff") },
  { pack: "luxury", id: "lux-emerald-gold", label: "Emerald Gold", layout: "mag", look: "deco", palette: pal("Emerald Gold", "#052e22", "#021810", "#f1e7c8", "#d4b04c", "#021810") },
  { pack: "luxury", id: "lux-burgundy", label: "Burgundy", layout: "frame", look: "elegant", palette: pal("Burgundy", "#4a0d1d", "#26060f", "#f6e6d0", "#d9b26a", "#26060f") },
  { pack: "luxury", id: "lux-marble", label: "Marble", layout: "split", look: "editorial", palette: pal("Marble", "#f4f3f0", "#dcdad5", "#1b1b1b", "#b08d3c", "#ffffff") },
  { pack: "luxury", id: "lux-coin-noir", label: "Gold Coin Noir", layout: "coin", look: "gold3d", palette: pal("Gold Coin Noir", "#1b1b20", "#050507", "#fff4d6", "#e0b43c", "#17110a") },
  { pack: "luxury", id: "lux-slab-gold", label: "Gold Slab", layout: "slab", look: "gold3d", palette: pal("Gold Slab", "#2a2418", "#0d0a05", "#fff4d6", "#e8bd45", "#17110a") },
  { pack: "luxury", id: "lux-champagne-night", label: "Champagne Night", layout: "tilt", look: "bokeh", palette: pal("Champagne Night", "#241a0a", "#0e0904", "#fff6e0", "#e6c068", "#1a1205") },
  { pack: "luxury", id: "lux-noir-bokeh", label: "Noir Bokeh", layout: "arch", look: "bokeh", palette: pal("Noir Bokeh", "#0e0e12", "#050507", "#ffffff", "#d9d3c3", "#0e0e12") },
  { pack: "luxury", id: "lux-royal-navy", label: "Royal Navy", layout: "strip", look: "elegant", palette: pal("Royal Navy", "#0b1530", "#050a1a", "#f5ecd7", "#e3c26a", "#0b1530") },
  { pack: "luxury", id: "lux-heritage", label: "Heritage", layout: "arch", look: "vintage", palette: pal("Heritage", "#efe3c8", "#dcc89c", "#2a1c0e", "#8a1c2b", "#ffffff") },
  { pack: "luxury", id: "lux-smoked-glass", label: "Smoked Glass", layout: "glass", look: "glass", palette: pal("Smoked Glass", "#3a3a44", "#0c0c10", "#ffffff", "#e5c26b", "#15120a") },
  // Kids: bright and playful
  { pack: "kids", id: "kid-bubblegum", label: "Bubblegum", layout: "tilt", look: "pop", palette: pal("Bubblegum", "#ffc2e2", "#ff8fc7", "#3a0a2e", "#5b3bff", "#ffffff") },
  { pack: "kids", id: "kid-sunny-play", label: "Sunny Play", layout: "brutal", look: "pop", palette: pal("Sunny Play", "#fff06a", "#ffd21f", "#241a00", "#ff4f81", "#ffffff") },
  { pack: "kids", id: "kid-sky-pop", label: "Sky Pop", layout: "arch", look: "pop", palette: pal("Sky Pop", "#9be0ff", "#5ec2ff", "#06263d", "#ff7a2f", "#ffffff") },
  { pack: "kids", id: "kid-grape", label: "Grape Memphis", layout: "tilt", look: "memphis", palette: pal("Grape Memphis", "#c9b3ff", "#a07dff", "#1b0b3d", "#ffdc33", "#1b0b3d") },
  { pack: "kids", id: "kid-lime", label: "Lime Memphis", layout: "hero", look: "memphis", palette: pal("Lime Memphis", "#d6ff6b", "#b4f03a", "#12260a", "#ff4fa3", "#ffffff") },
  { pack: "kids", id: "kid-coral", label: "Coral Fun", layout: "badge", look: "memphis", palette: pal("Coral Fun", "#ffb3a1", "#ff8a73", "#3a1008", "#2563eb", "#ffffff") },
  { pack: "kids", id: "kid-party-rainbow", label: "Party Rainbow", layout: "arch", look: "party", palette: pal("Party Rainbow", "#2b1055", "#150833", "#ffffff", "#ffcf33", "#2b1055") },
  { pack: "kids", id: "kid-candy-party", label: "Candy Party", layout: "circle", look: "party", palette: pal("Candy Party", "#3a0a3a", "#1d041d", "#ffffff", "#ff6fcf", "#ffffff") },
  { pack: "kids", id: "kid-cotton-candy", label: "Cotton Candy", layout: "frame", look: "y2k", palette: pal("Cotton Candy", "#ffe0f6", "#c9f0ff", "#3a0a4a", "#ff5fd2", "#ffffff") },
  { pack: "kids", id: "kid-splash", label: "Splash Pool", layout: "arch", look: "waves", palette: pal("Splash Pool", "#c8f1ff", "#7fd6ff", "#06304a", "#ff6b3d", "#ffffff") },
  { pack: "kids", id: "kid-toy-box", label: "Toy Box", layout: "split", look: "pastel", palette: pal("Toy Box", "#fff0c9", "#ffd9a0", "#3a2200", "#ff5d8f", "#ffffff") },
  { pack: "kids", id: "kid-super-hero", label: "Super Hero", layout: "strip", look: "halftone", palette: pal("Super Hero", "#3b82f6", "#1d4ed8", "#ffffff", "#ffe14d", "#15110d") },
];

export const templateById = (id) => TEMPLATES.find((t) => t.id === id) || PACK_TEMPLATES.find((t) => t.id === id) || null;

// ── occasions: ready words for any business, any time of year (no festivals, no mention of reviews) ──
export const OCCASIONS = [
  { id: "weekend", emoji: "🎉", label: "Weekend special", headline: "🎉 Weekend special! 20% off on everything this Saturday & Sunday", badge: "20% OFF", cta: "Visit us this weekend" },
  { id: "opening", emoji: "🎊", label: "Grand opening", headline: "🎊 Grand opening! Come and celebrate with special launch prices", badge: "OPENING OFFER", cta: "Visit us today" },
  { id: "new", emoji: "🆕", label: "New arrival", headline: "🆕 New arrivals are here! Be the first to try them", badge: "JUST IN", cta: "See what’s new" },
  { id: "clearance", emoji: "🏷️", label: "Clearance sale", headline: "🏷️ Clearance sale! Big savings while stock lasts", badge: "UP TO 50% OFF", cta: "Shop now" },
  { id: "happy", emoji: "⏰", label: "Happy hours", headline: "⏰ Happy hours 4–7 pm! Buy 1, get 1 free", badge: "BUY 1 GET 1", cta: "Come by today" },
  { id: "limited", emoji: "⚡", label: "Today only", headline: "⚡ Today only! A special price you won’t see again", badge: "TODAY ONLY", cta: "Don’t miss out" },
  { id: "summer", emoji: "☀️", label: "Summer", headline: "☀️ Beat the heat! Summer special offers all week", badge: "SUMMER SALE", cta: "Visit us today" },
  { id: "monsoon", emoji: "🌧️", label: "Monsoon", headline: "🌧️ Monsoon special! Cosy savings on rainy days", badge: "10% OFF", cta: "Visit us today" },
  { id: "winter", emoji: "❄️", label: "Winter", headline: "❄️ Winter warm-up! Special winter prices this week", badge: "WINTER SALE", cta: "Visit us today" },
  { id: "flash", emoji: "💥", label: "Flash sale", headline: "💥 Flash sale! Prices drop for the next few hours only", badge: "FLASH SALE", cta: "Grab it now" },
  { id: "combo", emoji: "🎁", label: "Combo deal", headline: "🎁 Combo deal! Get more for less when you pick two or more", badge: "COMBO OFFER", cta: "Get the deal" },
  { id: "trial", emoji: "🆓", label: "Free trial", headline: "🆓 Try us free! Your first visit is on us", badge: "FREE TRIAL", cta: "Book your slot" },
  { id: "members", emoji: "⭐", label: "Members only", headline: "⭐ Just for our regulars! A special price you can use all month", badge: "MEMBERS OFFER", cta: "Show this at the counter" },
  { id: "bestseller", emoji: "🔥", label: "Best seller", headline: "🔥 Our best sellers are back! Come and see why everyone loves them", badge: "BEST SELLER", cta: "Visit us today" },
  { id: "booknow", emoji: "📞", label: "Book now", headline: "📞 Limited slots this week! Book now and save", badge: "BOOK & SAVE", cta: "Call now" },
  { id: "thanks", emoji: "💛", label: "Thank you", headline: "💛 Thank you for being with us! Enjoy a little treat on us", badge: "FREE GIFT", cta: "Claim yours" },
];
