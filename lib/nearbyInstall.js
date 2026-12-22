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

export function detectInstall({ ua = "", standalone = false, hasPrompt = false, maxTouchPoints = 0, waited = false } = {}) {
  if (standalone) return "installed";
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && maxTouchPoints > 1);
  if (IN_APP.test(ua)) return "inapp";
  if (ios) return "ios";
  if (hasPrompt) return "prompt";
  const android = /Android/i.test(ua);
  const chromium = /Chrome\/|CriOS|EdgA|SamsungBrowser/i.test(ua);
  if (waited && android && chromium) return "menu"; // Android browsers can install from the menu even when no button was offered
  return "none";
}

const DAY = 86_400_000;

/** How long to leave the customer alone after "Not now": 3 days, then 14, then 60. */
export const snoozeMs = (dismissals) => (dismissals <= 1 ? 3 : dismissals === 2 ? 14 : 60) * DAY;

export const EMPTY_STATE = { dismissals: 0, until: 0, done: false, visits: 0 };

export function readState(raw) {
  try {
    const s = JSON.parse(raw || "null");
    if (!s || typeof s !== "object") return { ...EMPTY_STATE };
    return {
      dismissals: Number.isInteger(s.dismissals) && s.dismissals >= 0 ? Math.min(s.dismissals, 50) : 0,
      until: Number.isFinite(s.until) ? s.until : 0,
      done: s.done === true,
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
export const mayNudge = (kind, s, now = Date.now()) => !["installed", "none"].includes(kind) && !s.done && now >= s.until;

/** The moment to ask: after the customer saves a product, on a second visit, or after a short time on the page. */
export const nudgeDelayMs = (s) => (s.visits >= 2 ? 4000 : 25_000);

/** Android address for "open this page in Chrome" from inside another app. */
export const chromeIntentUrl = (href) => {
  const u = new URL(href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;end`;
};
