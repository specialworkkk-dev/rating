import assert from "node:assert/strict";
import { test } from "node:test";
import { heardText, listenerOf, listensIn, spokenQuery, voiceLangs, voiceNext, voiceProblem, voiceSays } from "../lib/voiceCore.js";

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

test("every reason to stop has a message, and a busy microphone is not called blocked", () => {
  assert.equal(voiceProblem("aborted"), "vcBusy");
  assert.equal(voiceProblem("audio-capture"), "vcBusy");
  assert.equal(voiceProblem("not-allowed"), "vcDenied");
  assert.equal(voiceProblem("network"), "vcFail");
  assert.equal(voiceProblem("something-new"), "vcFail");
  for (const e of ["ended", "quiet", "no-speech"]) assert.equal(voiceProblem(e), "vcNone");
});

test("a listening that failed: tried again, or in the next language, and never for ever", () => {
  for (const error of ["aborted", "audio-capture", "ended"]) assert.deepEqual([0, 1, 2].map((same) => voiceNext({ error, same, left: 1 })), ["same", "same", "next"], error);
  assert.equal(voiceNext({ error: "aborted", same: 2, left: 0 }), "");
  assert.equal(voiceNext({ error: "language-not-supported", left: 2 }), "next");
  assert.equal(voiceNext({ error: "language-not-supported", left: 0 }), "");
  assert.equal(voiceNext({ error: "network", left: 1 }), "next");
  assert.equal(voiceNext({ error: "network", left: 1, online: false }), "");
  assert.equal(voiceNext({ error: "not-allowed", left: 2 }), "", "the customer said no: not asked again");
  assert.equal(voiceNext({ error: "not-allowed", left: 2, allowed: true }), "same");
  for (const error of ["quiet", "no-speech", "service-not-allowed"]) assert.equal(voiceNext({ error, left: 2, allowed: true }), "", error);
});

test("the languages: the app's own first, and the screen says when it is another", () => {
  assert.deepEqual(["en", "hi", "gu", "xx"].map((l) => voiceLangs(l)[0]), ["en-IN", "hi-IN", "gu-IN", "en-IN"]);
  assert.equal(listensIn("gu-IN", "gu"), "");
  assert.equal(listensIn("en-US", "en"), "");
  assert.equal(listensIn("hi-IN", "gu"), "हिन्दी");
  const says = (v) => voiceSays(v, "ask", "wait", "hear", "in {x}");
  assert.deepEqual([{ state: "ask" }, { state: "wait", as: "English" }, { state: "hear", as: "" }, { state: "hear", as: "English" }].map(says), ["ask", "wait", "hear", "in English"]);
});
