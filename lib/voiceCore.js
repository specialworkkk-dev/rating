// Searching by voice in the customer app (components/useVoice.js). Pure, so tests can use it.
// The phone's own browser turns speech into words; the app and its servers never get the sound.

// The app's language first; the others are for a phone that can't listen in it (many have no Gujarati).
const VOICE_LANGS = { en: ["en-IN", "en-US"], hi: ["hi-IN", "en-IN"], gu: ["gu-IN", "hi-IN", "en-IN"] };
export const voiceLangs = (lang) => VOICE_LANGS[lang] || VOICE_LANGS.en;
/** The name to show when the phone listens in another language than the app's; "" when it is the app's own. */
export const listensIn = (code, lang) => (code.slice(0, 2) === voiceLangs(lang)[0].slice(0, 2) ? "" : { en: "English", hi: "हिन्दी", gu: "ગુજરાતી" }[code.slice(0, 2)] || "");

export const QUICK_MS = 1200; // a listening that is over sooner than this, without a word, never really began
export const RETRY_MS = [400, 900]; // the microphone may still be held by the last listening (right after another language was chosen): wait, and try again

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

/** The browser's reason for stopping, as one of our messages. Never nothing: when the customer stops it, nobody asks. */
export const voiceProblem = (error) =>
  ({ aborted: "vcBusy", "audio-capture": "vcBusy", stuck: "vcBusy", "no-speech": "vcNone", quiet: "vcNone", ended: "vcNone", "not-allowed": "vcDenied", "service-not-allowed": "vcNo", "language-not-supported": "vcNo" })[error] ?? "vcFail";

/**
 * A listening stopped without a word: what now? "same": once more in this language, "next": in the next language, "": give up and say why.
 * `error`: the browser's word, or ours: "ended" (over at once, no reason given), "quiet" (listened, heard nothing), "stuck" (never began). On Android a microphone that is still
 * busy is called "audio-capture", and a listener that isn't ready "aborted": both are fine a moment later. `same`: how often this language was tried again already;
 * `left`: languages not tried yet; `allowed`: this site surely may use the microphone; `online`.
 */
export function voiceNext({ error, same = 0, left = 0, allowed = false, online = true }) {
  const again = same < RETRY_MS.length ? "same" : left ? "next" : "";
  if (["aborted", "audio-capture", "ended"].includes(error)) return again;
  if (error === "stuck") return same ? "" : "same";
  if (error === "not-allowed") return allowed && !same ? "same" : ""; // (also the phone's answer to "too many at once")
  if (error === "language-not-supported") return left ? "next" : "";
  if (error === "network") return online && left ? "next" : "";
  return "";
}

/** The line under the button while it is on. `v`: what components/useVoice.js gives; then the texts for each state, and the one with "{x}" for another language. */
export const voiceSays = (v, ask, wait, hear, hearAs) => (v.state === "wait" ? wait : v.state !== "hear" ? ask : v.as ? hearAs.replace("{x}", () => v.as) : hear);
