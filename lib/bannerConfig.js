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
