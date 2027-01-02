// Nearby Deals: getting customers to install the app. Pure rules (no browser needed), so tests can use them.
//
// Where the customer is decides what we can offer:
//   installed  already running as an app: nothing to ask
//   prompt     Chrome / Edge / Samsung browser gave us the install button
//   ios        iPhone / iPad: no button exists, so we show the Share → Add to Home Screen steps
//   inapp      inside WhatsApp / Instagram / Facebook: installing is impossible there, so "open in your browser" first
//   menu       a browser that can install but did not give us the button (yet): show the menu steps
//   none       cannot install (nothing to show)

const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Snapchat|Line\/|MicroMessenger|Twitter|TikTok|; wv\)/i;

/** `done`: this phone is known to have the app. The browser offers its button only when the app is not there, so an offer means it was removed since. */
export function detectInstall({ ua = "", standalone = false, done = false, hasPrompt = false, maxTouchPoints = 0, waited = false } = {}) {
  if (standalone || (done && !hasPrompt)) return "installed";
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && maxTouchPoints > 1);
  if (IN_APP.test(ua)) return "inapp";
  if (ios) return "ios";
  if (hasPrompt) return "prompt";
  const android = /Android/i.test(ua);
  const chromium = /Chrome\/|CriOS|EdgA|SamsungBrowser|Firefox\//i.test(ua);
  if (waited && android && chromium) return "menu"; // Android browsers can install from the menu even when no button was offered
  return "none";
}

const DAY = 86_400_000;

/** How long the big card stays away after "Not now": a day, then 3, then a week each time. The small bar comes back sooner (BAR_MS). */
export const snoozeMs = (dismissals) => (dismissals <= 1 ? 1 : dismissals === 2 ? 3 : 7) * DAY;
/** The small reminder bar, once closed, is back on the next visit: this much later. */
export const BAR_MS = 4 * 3_600_000;

export const EMPTY_STATE = { dismissals: 0, until: 0, done: false, visits: 0, bar: 0 };

export function readState(raw) {
  try {
    const s = JSON.parse(raw || "null");
    if (!s || typeof s !== "object") return { ...EMPTY_STATE };
    return {
      dismissals: Number.isInteger(s.dismissals) && s.dismissals >= 0 ? Math.min(s.dismissals, 50) : 0,
      until: Number.isFinite(s.until) ? s.until : 0,
      done: s.done === true,
      bar: Number.isFinite(s.bar) ? s.bar : 0,
      visits: Number.isInteger(s.visits) && s.visits >= 0 ? Math.min(s.visits, 1000) : 0,
    };
  } catch {
    return { ...EMPTY_STATE };
  }
}

export const dismiss = (s, now = Date.now()) => ({ ...s, dismissals: s.dismissals + 1, until: now + snoozeMs(s.dismissals + 1) });
export const markDone = (s) => ({ ...s, done: true });
export const countVisit = (s) => ({ ...s, visits: s.visits + 1 });

/** May the install card pop up on its own now? (The Install button in the header always works.) */
export const mayNudge = (kind, s, now = Date.now()) => offers(kind) && !rests(s.until, 7 * DAY, now);
/** May the small bar show now? On every visit of a phone without the app, unless it was closed just before. */
export const mayBar = (kind, s, now = Date.now()) => offers(kind) && !rests(s.bar, BAR_MS, now);
export const closeBar = (s, now = Date.now()) => ({ ...s, bar: now + BAR_MS });
export const offers = (kind) => Boolean(kind) && kind !== "installed" && kind !== "none";
// (A rest longer than any we give comes from an older version, or a phone whose date was wrong: it doesn't count.)
const rests = (until, most, now) => until > now && until - now <= most;

/** The moment to ask: after the customer saves a product, on a second visit, or after a short time on the page. */
export const nudgeDelayMs = (s) => (s.visits >= 2 ? 4000 : 25_000);

/**
 * Opened from the home screen, but not as the real app that Chrome's "Install" makes? Then it is a "shortcut", and Chrome's logo comes first. `apps`: the browser's
 * answer to "which of our apps are on this phone" (undefined: it can't say). Only Chrome on Android; the others make their icons in their own way.
 */
export const mayBeShortcut = ({ ua = "", brands = [], standalone = false, apps } = {}) =>
  Boolean(standalone && /Android/.test(ua) && /Chrome\//.test(ua) && !/SamsungBrowser|EdgA|OPR\/|YaBrowser|; wv\)/.test(ua) && (!brands?.length || brands.some((b) => b.brand === "Google Chrome")) && Array.isArray(apps) && !apps.length);

/** Android address for "open this page in Chrome" from inside another app. */
export const chromeIntentUrl = (href) => {
  const u = new URL(href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;end`;
};
