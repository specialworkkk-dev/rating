// Searching by voice in the customer app (components/useVoice.js). Pure, so tests can use it.
// The phone's own browser turns speech into words; the app and its servers never get the sound.

export const VOICE_LANG = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };

// Pages opened inside another app: the browser part there says it can listen, but never does.
const IN_APP = /; wv\)|\bFBAN\b|\bFBAV\b|\bInstagram\b|\bLine\/|\bSnapchat\b/;

/** The browser's listener (a class), or null when this browser has none that works. `w`: window. */
export function listenerOf(w) {
  const SR = w?.SpeechRecognition || w?.webkitSpeechRecognition;
  if (!SR || !w.isSecureContext || IN_APP.test(w.navigator?.userAgent || "")) return null;
  const policy = w.document?.permissionsPolicy || w.document?.featurePolicy;
  if (policy?.allowsFeature && !policy.allowsFeature("microphone")) return null; // an older saved copy of the page, from before the microphone was allowed
  return SR;
}

/** All that was heard so far, from the browser's results. Some phones give each part again with the words before it: those are not said twice. */
export function heardText(results) {
  let out = "";
  for (const r of Array.from(results || [])) {
    const part = String(r?.[0]?.transcript || "").trim();
    if (!part) continue;
    out = !out || part.toLowerCase().startsWith(out.toLowerCase()) ? part : `${out} ${part}`;
  }
  return out;
}

/** What was said, as a search: without the full stop that phones put at the end, and no longer than the search box takes. */
export const spokenQuery = (text, max = 60) => {
  const words = String(text || "").replace(/[.,!?;:।॥"“”]+(?=\s|$)/gu, "").replace(/\s+/g, " ").trim();
  if (words.length <= max) return words;
  const cut = words.slice(0, max + 1);
  return cut.slice(0, cut.includes(" ") ? cut.lastIndexOf(" ") : max).trim();
};

/** The browser's reason for stopping, as one of our messages ("" says nothing: the customer stopped it). */
export const voiceProblem = (error) =>
  ({ aborted: "", "no-speech": "vcNone", "not-allowed": "vcDenied", "audio-capture": "vcDenied", "service-not-allowed": "vcNo", "language-not-supported": "vcNo" })[error] ?? "vcFail";
