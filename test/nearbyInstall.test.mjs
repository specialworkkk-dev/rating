import assert from "node:assert/strict";
import test from "node:test";
import { chromeIntentUrl, countVisit, detectInstall, dismiss, EMPTY_STATE, markDone, mayNudge, nudgeDelayMs, readState, snoozeMs } from "../lib/nearbyInstall.js";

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

test("after 'Not now' we back off: 3 days, then 14, then 60", () => {
  const day = 86_400_000;
  assert.equal(snoozeMs(1), 3 * day);
  assert.equal(snoozeMs(2), 14 * day);
  assert.equal(snoozeMs(3), 60 * day);
  assert.equal(snoozeMs(9), 60 * day);
  let s = { ...EMPTY_STATE };
  assert.equal(mayNudge("prompt", s, 1000), true);
  s = dismiss(s, 1000);
  assert.equal(s.dismissals, 1);
  assert.equal(mayNudge("prompt", s, 1000 + 2 * day), false);
  assert.equal(mayNudge("prompt", s, 1000 + 3 * day), true);
  s = dismiss(s, 5000);
  assert.equal(s.until, 5000 + 14 * day);
});

test("never nag someone who installed, or who cannot install", () => {
  assert.equal(mayNudge("prompt", markDone({ ...EMPTY_STATE }), 0), false);
  assert.equal(mayNudge("installed", EMPTY_STATE, 0), false);
  assert.equal(mayNudge("none", EMPTY_STATE, 0), false);
  for (const k of ["prompt", "ios", "inapp", "menu"]) assert.equal(mayNudge(k, EMPTY_STATE, 0), true, k);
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
  assert.deepEqual(readState(JSON.stringify({ dismissals: 2, until: 99, done: true, visits: 7 })), { dismissals: 2, until: 99, done: true, visits: 7 });
});

test("open-in-Chrome address for Android", () => {
  assert.equal(chromeIntentUrl("https://rating-flax-delta.vercel.app/nearby?source=x"), "intent://rating-flax-delta.vercel.app/nearby?source=x#Intent;scheme=https;package=com.android.chrome;end");
});
