// Shareable cards for the RBT community (news, burn report, milestone…), made in Admin → Coin and
// downloaded or posted to Telegram. This file is plain rules and data (no browser, no server, no
// database), so the admin screen, the server and the tests all use the same limits.
import { plainText } from "./coinCelebrations.js";

export const CARD_TYPES = [
  { id: "news", label: "News", kicker: "NEWS", emoji: "📢" },
  { id: "announcement", label: "Announcement", kicker: "ANNOUNCEMENT", emoji: "🔔" },
  { id: "event", label: "Event", kicker: "EVENT", emoji: "📅" },
  { id: "burn", label: "Burn report", kicker: "DAILY BURN", emoji: "🔥" },
  { id: "milestone", label: "Milestone", kicker: "MILESTONE", emoji: "🏆" },
  { id: "thanks", label: "Thank you", kicker: "THANK YOU", emoji: "🙏" },
];

export const CARD_THEMES = [
  { id: "gold", label: "Gold", bg1: "#0b0a08", bg2: "#241b07", accent: "#f7c948", text: "#f4efe2", onAccent: "#1a1405", dark: true },
  { id: "fire", label: "Fire", bg1: "#150604", bg2: "#45140a", accent: "#ff8a3d", text: "#fff0e6", onAccent: "#1f0a03", dark: true },
  { id: "night", label: "Night", bg1: "#070a18", bg2: "#171c45", accent: "#9fb4ff", text: "#eef1ff", onAccent: "#0b1030", dark: true },
  { id: "light", label: "Light", bg1: "#fffaf0", bg2: "#f3e6c3", accent: "#b57a00", text: "#1b1608", onAccent: "#fff7e0", dark: false },
];

export const CARD_SIZES = [
  { id: "square", label: "Square (1080 × 1080)", w: 1080, h: 1080 },
  { id: "wide", label: "Wide (1280 × 720)", w: 1280, h: 720 },
];

export const CARD_EMOJIS = ["", "🔥", "🚀", "🎉", "🪙", "📢", "📅", "🙏", "🏆", "✅", "🎁", "🔔"];

export const LIMITS = { title: 60, message: 220, bigNumber: 14, bigLabel: 32, dateLine: 40, footer: 50, caption: 1000 };

export const DEFAULT_CARD = {
  type: "news",
  theme: "gold",
  size: "square",
  emoji: "📢",
  title: "",
  message: "",
  bigNumber: "",
  bigLabel: "",
  dateLine: "",
  footer: "",
  disclaimer: true,
  logo: true,
};

const has = (list, id) => list.some((x) => x.id === id);
export const typeOf = (id) => CARD_TYPES.find((t) => t.id === id) || CARD_TYPES[0];
export const themeOf = (id) => CARD_THEMES.find((t) => t.id === id) || CARD_THEMES[0];
export const sizeOf = (id) => CARD_SIZES.find((t) => t.id === id) || CARD_SIZES[0];

/** Plain text only, one line (the card draws its own line breaks). */
const oneLine = (v, max) => plainText(v, max);

/** Clean whatever the screen sends into a card spec the drawing code can trust. Never throws. */
export function cleanCardFields(raw) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    type: has(CARD_TYPES, r.type) ? r.type : DEFAULT_CARD.type,
    theme: has(CARD_THEMES, r.theme) ? r.theme : DEFAULT_CARD.theme,
    size: has(CARD_SIZES, r.size) ? r.size : DEFAULT_CARD.size,
    emoji: CARD_EMOJIS.includes(r.emoji) ? r.emoji : "",
    title: oneLine(r.title, LIMITS.title),
    message: oneLine(r.message, LIMITS.message),
    bigNumber: oneLine(r.bigNumber, LIMITS.bigNumber),
    bigLabel: oneLine(r.bigLabel, LIMITS.bigLabel),
    dateLine: oneLine(r.dateLine, LIMITS.dateLine),
    footer: oneLine(r.footer, LIMITS.footer),
    disclaimer: r.disclaimer !== false,
    logo: r.logo !== false,
  };
}

/** The caption posted with the card: plain text, line breaks kept, capped for Telegram (1024 characters). */
export function cleanCaption(v) {
  if (typeof v !== "string") return "";
  return v
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, LIMITS.caption);
}

// Words that sound like a promise of price or profit. The cards are for plain news, so they are refused
// (this protects the project with the CA and lawyer; it is a safety net for slips, not a legal review).
const HYPE = [
  "guaranteed", "guarantee", "guarantees", "risk-free", "risk free", "riskfree", "100x", "10x", "1000x", "50x",
  "to the moon", "moon", "mooning", "lambo", "get rich", "pump", "pumping", "easy money", "double your", "triple your",
  "passive income", "invest now", "buy now", "will go up", "price will", "sure profit", "free money", "next bitcoin",
];
const HYPE_RES = HYPE.map((w) => [w, new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")}($|[^a-z0-9])`, "i")]);

/** Words in `text` that promise a price or profit (empty list = fine). */
export function findHypeWords(text) {
  const t = typeof text === "string" ? text : Array.isArray(text) ? text.join("\n") : "";
  const found = [];
  for (const [w, re] of HYPE_RES) if (re.test(t)) found.push(w);
  return found;
}

/** Everything the viewer will read on the card, plus the caption, as one string to check. */
export const cardTexts = (f) => [f.title, f.message, f.bigNumber, f.bigLabel, f.dateLine, f.footer].filter(Boolean).join("\n");

/**
 * The channel to post to: "@name" (public channel) or a numeric id like -1001234567890.
 * Accepts "name", "@name", "t.me/name" and "https://t.me/name". Returns the cleaned value or null.
 */
export function cleanChatTarget(v) {
  if (typeof v !== "string") return null;
  let s = v.trim();
  if (!s) return null;
  s = s.replace(/^https?:\/\//i, "").replace(/^(www\.)?(t|telegram)\.me\//i, "").replace(/[/?#].*$/, "");
  if (/^-100\d{6,14}$/.test(s)) return s;
  s = s.replace(/^@/, "");
  return /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(s) ? `@${s}` : null;
}

/** The public channel name in a t.me link (https://t.me/name), or null for invite links (t.me/+abc) and groups we can't tell. */
export function chatFromTelegramUrl(url) {
  if (typeof url !== "string") return null;
  const m = /^https:\/\/(?:t|telegram)\.me\/([A-Za-z][A-Za-z0-9_]{4,31})\/?$/.exec(url.trim());
  return m ? `@${m[1]}` : null;
}

/** A link to one posted message, when the channel is public (null otherwise). */
export function postUrl(chat, messageId) {
  return typeof chat === "string" && chat.startsWith("@") && Number.isInteger(messageId) ? `https://t.me/${chat.slice(1)}/${messageId}` : null;
}

/** Read the size of a PNG from its header (no decoding). Returns { w, h } or null when it isn't a PNG. */
export function pngSize(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length < 24 || sig.some((x, i) => b[i] !== x)) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { w: dv.getUint32(16), h: dv.getUint32(20) };
}

/** True when the picture has the exact size of one of our cards. */
export const isCardSize = (s) => Boolean(s) && CARD_SIZES.some((z) => z.w === s.w && z.h === s.h);
