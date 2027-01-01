import assert from "node:assert/strict";
import { test } from "node:test";
import { heardText, listenerOf, spokenQuery, voiceProblem } from "../lib/voiceCore.js";

const res = (...parts) => parts.map((p) => [{ transcript: p }]);

test("what was heard: parts are joined, and not said twice", () => {
  assert.equal(heardText(res("red ", "onion")), "red onion");
  assert.equal(heardText(res("red", "red onion", "red onion 1 kg")), "red onion 1 kg");
  assert.equal(heardText(res("", "टमाटर")), "टमाटर");
  assert.equal(heardText(null), "");
});

test("a spoken search: no full stop, and it fits the search box", () => {
  assert.equal(spokenQuery(" Tomato. "), "Tomato");
  assert.equal(spokenQuery("टमाटर।"), "टमाटर");
  assert.equal(spokenQuery("milk, 1.5 litre"), "milk 1.5 litre");
  assert.ok(spokenQuery("tomato ".repeat(30)).length <= 60);
  assert.match(spokenQuery("tomato ".repeat(30)), /tomato$/);
  assert.equal(spokenQuery("?"), "");
});

test("the button: only where the browser can really listen", () => {
  const SR = class {};
  const w = (x = {}) => ({ webkitSpeechRecognition: SR, isSecureContext: true, navigator: { userAgent: "Chrome Mobile" }, document: {}, ...x });
  assert.equal(listenerOf(w()), SR);
  assert.equal(listenerOf(w({ webkitSpeechRecognition: undefined })), null);
  assert.equal(listenerOf(w({ isSecureContext: false })), null);
  assert.equal(listenerOf(w({ navigator: { userAgent: "Linux; Android 14; Pixel; wv) Chrome" } })), null);
  assert.equal(listenerOf(w({ navigator: { userAgent: "iPhone Instagram 300" } })), null);
  assert.equal(listenerOf(w({ document: { featurePolicy: { allowsFeature: () => false } } })), null);
});

test("every reason to stop has a message; the customer stopping it has none", () => {
  assert.equal(voiceProblem("aborted"), "");
  assert.equal(voiceProblem("not-allowed"), "vcDenied");
  assert.equal(voiceProblem("network"), "vcFail");
  assert.equal(voiceProblem("something-new"), "vcFail");
});
