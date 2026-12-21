// The owner's optional "link card": a share link that shows up as a card (picture + title) when it is
// pasted into WhatsApp, Telegram or Facebook, and opens the shop's offers page or shop page when tapped.
// Pure logic, no database and no framework, so `npm test` can run it with plain Node.
// It never points at the rating page: like the offer posters, a card leads to offers / the shop page only.

export const LINK_CARD_STYLES = {
  sunset: { label: "Sunset", from: "#f59e0b", to: "#b45309", text: "#ffffff", chip: "#ffffff", chipText: "#92400e" },
  forest: { label: "Forest", from: "#10b981", to: "#047857", text: "#ffffff", chip: "#ffffff", chipText: "#065f46" },
  night: { label: "Night", from: "#1e293b", to: "#020617", text: "#ffffff", chip: "#fbbf24", chipText: "#1c1917" },
  rose: { label: "Rose", from: "#fb7185", to: "#be123c", text: "#ffffff", chip: "#ffffff", chipText: "#9f1239" },
  ocean: { label: "Ocean", from: "#38bdf8", to: "#1d4ed8", text: "#ffffff", chip: "#ffffff", chipText: "#1e3a8a" },
  light: { label: "Light", from: "#ffffff", to: "#f5f5f4", text: "#1c1917", chip: "#1c1917", chipText: "#ffffff" },
};
const has = (obj, key) => typeof key === "string" && Object.prototype.hasOwnProperty.call(obj, key); // (older phones lack Object.hasOwn)
export const LINK_CARD_TARGETS = ["offers", "shop"];
export const LINK_CARD_LINE_MAX = 60;
export const DEFAULT_LINK_CARD = { on: false, target: "offers", style: "sunset", line: "" };

/** The words on the card when the owner didn't write their own. */
export const defaultLine = (target) => (target === "shop" ? "Menu, timings and offers" : "Tap to see our latest offers");

/**
 * What the owner sent → a clean saved value, or { error }. `can` says which pages this shop has
 * ({ offers, shop }), so a card can't point at a page the shop doesn't have.
 */
export function cleanLinkCard(input, can = {}) {
  const v = input && typeof input === "object" ? input : {};
  const on = v.on === true;
  const target = LINK_CARD_TARGETS.includes(v.target) ? v.target : null;
  if (!target) return { error: "Choose where the card should open." };
  const style = has(LINK_CARD_STYLES, v.style) ? v.style : null;
  if (!style) return { error: "Choose a card style." };
  // Control characters out; tidy spaces; a plain-text line only (it is never treated as HTML).
  const line = (typeof v.line === "string" ? v.line : "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, LINK_CARD_LINE_MAX);
  if (on && !can[target]) {
    return { error: target === "offers" ? "Your shop doesn't have the Offers page switched on." : "Your shop doesn't have a published Shop page." };
  }
  return { value: { on, target, style, line } };
}

/** What is stored on a shop, always complete (older shops have nothing stored). */
export function plainLinkCard(stored) {
  const s = stored && typeof stored === "object" ? stored : {};
  return {
    on: s.on === true,
    target: LINK_CARD_TARGETS.includes(s.target) ? s.target : DEFAULT_LINK_CARD.target,
    style: has(LINK_CARD_STYLES, s.style) ? s.style : DEFAULT_LINK_CARD.style,
    line: typeof s.line === "string" ? s.line.slice(0, LINK_CARD_LINE_MAX) : "",
  };
}

/**
 * The card picture is drawn with a basic built-in font, which has no Hindi / Gujarati letters.
 * Text with other scripts is left off the picture (the link's title and description still carry it).
 */
export const drawable = (text) => typeof text === "string" && text.length > 0 && /^[\p{Script=Latin}\p{N}\p{P}\p{S}\p{Z}\p{Extended_Pictographic}\u200d\ufe0f\u0300-\u036f]+$/u.test(text);

/** The button-looking label on the card picture. A still picture can't be tapped, so it says what is inside, not "tap". */
export const shareChip = (target) => (target === "shop" ? "Menu, timings & offers" : "See our offers");

/** Changes whenever what the card shows changes, so previews and downloads are never a stale copy. */
export const linkCardVersion = (c) => `${c.style}-${c.target}-${[...`${c.name}|${c.line}`].reduce((h, ch) => (h * 31 + ch.codePointAt(0)) >>> 0, 7).toString(36)}`;

/** Where a tap on the card goes, with the "this came from the card" mark the owner's counters use. */
export const cardDestination = (slug, target) => `/r/${slug}/${target === "shop" ? "shop" : "offers"}?from=card`;

const PREVIEW_BOT = /bot\b|bot\/|crawl|spider|facebookexternalhit|facebot|whatsapp|telegram|slackbot|slack-img|discord|preview|embedly|linkedin|pinterest|skypeuripreview|vkshare|viber|google-|googleother|bing|yandex|applebot|mastodon|iframely|quora link|redditbot/i;
/** True for link-preview robots (WhatsApp, Telegram, Facebook, Slack ...), which read the page header and don't follow redirects like people do. */
export const isPreviewBot = (ua) => PREVIEW_BOT.test(String(ua || ""));
