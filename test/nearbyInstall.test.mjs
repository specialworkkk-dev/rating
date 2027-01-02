import assert from "node:assert/strict";
import test from "node:test";
import { BAR_MS, chromeIntentUrl, closeBar, countVisit, detectInstall, dismiss, EMPTY_STATE, mayBar, mayBeShortcut, mayNudge, nudgeDelayMs, readState, snoozeMs } from "../lib/nearbyInstall.js";

const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const INSTAGRAM = `${IPHONE} Instagram 330.0`;
const WEBVIEW = "Mozilla/5.0 (Linux; Android 13; SM-A135F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36";
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0";

test("where the customer is decides what we offer", () => {
  assert.equal(detectInstall({ ua: ANDROID, hasPrompt: true }), "prompt");
  assert.equal(detectInstall({ ua: ANDROID, standalone: true, hasPrompt: true }), "installed");
  assert.equal(detectInstall({ ua: IPHONE }), "ios");
  assert.equal(detectInstall({ ua: "Macintosh", maxTouchPoints: 5 }), "ios", "iPad that says it is a Mac");
  assert.equal(detectInstall({ ua: INSTAGRAM }), "inapp");
  assert.equal(detectInstall({ ua: WEBVIEW }), "inapp");
  assert.equal(detectInstall({ ua: ANDROID }), "none", "no button yet: wait a little before showing menu steps");
  assert.equal(detectInstall({ ua: ANDROID, waited: true }), "menu");
  assert.equal(detectInstall({ ua: FIREFOX, waited: true }), "none");
  assert.equal(detectInstall({ ua: "" }), "none");
});

test("after 'Not now' the card is back after a day, then 3, then every week", () => {
  const day = 86_400_000;
  assert.deepEqual([1, 2, 3, 9].map((n) => snoozeMs(n) / day), [1, 3, 7, 7]);
  const t = 1_800_000_000_000;
  let s = dismiss({ ...EMPTY_STATE }, t);
  assert.equal(s.dismissals, 1);
  assert.equal(mayNudge("prompt", s, t + day - 1), false);
  assert.equal(mayNudge("prompt", s, t + day), true);
  s = dismiss(s, t);
  assert.equal(s.until, t + 3 * day);
  assert.equal(mayNudge("prompt", { ...EMPTY_STATE, until: t + 50 * day }, t), true, "a 60-day rest given by an older version is over");
});

test("the small bar: every visit, closed for a few hours only", () => {
  const t = 1_800_000_000_000;
  for (const k of ["prompt", "ios", "inapp", "menu"]) assert.equal(mayBar(k, EMPTY_STATE, t), true, k);
  for (const k of ["installed", "none", null]) assert.equal(mayBar(k, EMPTY_STATE, t), false, String(k));
  const s = closeBar(EMPTY_STATE, t);
  assert.equal(mayBar("prompt", s, t + 1000), false);
  assert.equal(mayBar("prompt", s, t + BAR_MS), true);
  assert.equal(mayBar("prompt", dismiss(EMPTY_STATE, t), t + 1000), true, "Not now on the card does not silence the bar");
});

test("whether the app is on the phone: known, kept, and taken back when it was removed", () => {
  assert.equal(detectInstall({ ua: ANDROID, done: true, waited: true }), "installed", "no menu steps for someone who has it");
  assert.equal(detectInstall({ ua: IPHONE, done: true }), "installed");
  assert.equal(detectInstall({ ua: ANDROID, done: true, hasPrompt: true }), "prompt", "the browser offers it again: it was removed");
  assert.equal(detectInstall({ ua: "Mozilla/5.0 (Android 14; Mobile; rv:128.0) Gecko/128.0 Firefox/128.0", waited: true }), "menu");
  for (const k of ["installed", "none"]) assert.equal(mayNudge(k, EMPTY_STATE, 0), false);
});

test("the second visit gets asked sooner than a first one", () => {
  assert.equal(nudgeDelayMs(EMPTY_STATE), 25_000);
  assert.equal(nudgeDelayMs(countVisit(countVisit(EMPTY_STATE))), 4000);
});

test("saved state is read safely", () => {
  assert.deepEqual(readState(null), EMPTY_STATE);
  assert.deepEqual(readState("not json"), EMPTY_STATE);
  assert.deepEqual(readState("[1,2]"), EMPTY_STATE);
  assert.deepEqual(readState(JSON.stringify({ dismissals: -4, until: "x", done: "yes", visits: 2.5 })), EMPTY_STATE);
  assert.deepEqual(readState(JSON.stringify({ dismissals: 2, until: 99, done: true, visits: 7, bar: 5 })), { dismissals: 2, until: 99, done: true, visits: 7, bar: 5 });
});

test("open-in-Chrome address for Android", () => {
  assert.equal(chromeIntentUrl("https://rating-flax-delta.vercel.app/nearby?source=x"), "intent://rating-flax-delta.vercel.app/nearby?source=x#Intent;scheme=https;package=com.android.chrome;end");
});

test("the Chrome logo question: only when Chrome on Android opened it from a home-screen icon that is not the real app", () => {
  const x = { ua: ANDROID, standalone: true, apps: [] };
  assert.equal(mayBeShortcut(x), true);
  assert.equal(mayBeShortcut({ ...x, apps: [{ platform: "webapp" }] }), false, "the real app");
  assert.equal(mayBeShortcut({ ...x, apps: undefined }), false, "the browser can't say");
  assert.equal(mayBeShortcut({ ...x, standalone: false }), false);
  assert.equal(mayBeShortcut({ ...x, ua: IPHONE }), false);
  assert.equal(mayBeShortcut({ ...x, ua: `${ANDROID} EdgA/126.0` }), false);
  assert.equal(mayBeShortcut({ ...x, brands: [{ brand: "Brave" }] }), false);
  assert.equal(mayBeShortcut({ ...x, brands: [{ brand: "Google Chrome" }] }), true);
});
