// Words about the fixed monthly price for a lari wala, in English, Hindi and Gujarati: the WhatsApp message the admin sends, and the lines of the
// payment pop-up. *stars* mark what is bold (WhatsApp does it by itself). Pure, so tests and the browser can use it.

const LOCALE = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };

/** With fewer than these in 30 days the numbers would not help: they are left out. */
export const MIN_OPENS = 10;
export const MIN_DIRECTIONS = 3;

const TEXT = {
  en: {
    hello: "Hello! This is about your shop *{name}* on Nearby Deals.",
    both: "In the last 30 days your shop was opened *{a} times* and customers asked for directions *{b} times*.",
    opens: "In the last 30 days your shop was opened *{a} times*.",
    due: "Your payment of *{rs}* is due on *{d}*.",
    late: "Your payment of *{rs}* was due on *{d}*. Please pay it now.",
    owes: "Your shop is not shown to customers now (last day: {d}). *{rs}* is still to be paid for the days it was shown. Pay it and we will show your shop again.",
    off: "Your shop is not shown to customers now (last day: {d}). Tell us when you want it back.",
  },
  hi: {
    hello: "नमस्ते! यह Nearby Deals पर आपकी दुकान *{name}* के बारे में है।",
    both: "पिछले 30 दिनों में आपकी दुकान *{a} बार* खोली गई और ग्राहकों ने *{b} बार* रास्ता पूछा।",
    opens: "पिछले 30 दिनों में आपकी दुकान *{a} बार* खोली गई।",
    due: "आपका *{rs}* का भुगतान *{d}* को देना है।",
    late: "आपका *{rs}* का भुगतान *{d}* को देना था। कृपया अभी भुगतान करें।",
    owes: "आपकी दुकान अभी ग्राहकों को नहीं दिख रही है (आखिरी दिन: {d})। जितने दिन दिखी, उसके *{rs}* बाकी हैं। भुगतान करें, हम दुकान फिर से दिखा देंगे।",
    off: "आपकी दुकान अभी ग्राहकों को नहीं दिख रही है (आखिरी दिन: {d})। फिर से दिखानी हो तो हमें बताएं।",
  },
  gu: {
    hello: "નમસ્તે! આ Nearby Deals પર તમારી દુકાન *{name}* વિશે છે.",
    both: "છેલ્લા 30 દિવસમાં તમારી દુકાન *{a} વાર* ખોલવામાં આવી અને ગ્રાહકોએ *{b} વાર* રસ્તો પૂછ્યો.",
    opens: "છેલ્લા 30 દિવસમાં તમારી દુકાન *{a} વાર* ખોલવામાં આવી.",
    due: "તમારું *{rs}* નું ચુકવણું *{d}* ના રોજ કરવાનું છે.",
    late: "તમારું *{rs}* નું ચુકવણું *{d}* ના રોજ કરવાનું હતું. કૃપા કરીને હમણાં ચૂકવો.",
    owes: "તમારી દુકાન હમણાં ગ્રાહકોને દેખાતી નથી (છેલ્લો દિવસ: {d}). જેટલા દિવસ દેખાઈ તેના *{rs}* બાકી છે. ચૂકવો એટલે અમે દુકાન ફરી બતાવીશું.",
    off: "તમારી દુકાન હમણાં ગ્રાહકોને દેખાતી નથી (છેલ્લો દિવસ: {d}). ફરી બતાવવી હોય તો અમને કહો.",
  },
};

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
const words = (lang) => TEXT[lang] || TEXT.en;
const rupees = (n) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const dayText = (key, lang = "en") => new Intl.DateTimeFormat(LOCALE[lang] || "en-IN", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`));

/** What customers did with the shop in 30 days, or "" when the numbers are too low to help. `n`: { open, directions }. */
export function resultLine(lang, n) {
  if (!(n?.open >= MIN_OPENS)) return "";
  return fill(n.directions >= MIN_DIRECTIONS ? words(lang).both : words(lang).opens, { a: n.open, b: n.directions });
}

/** "Your payment of ₹149 is due on 1 January." */
export const dueLine = (lang, { fee, due, late = false }) => fill(late ? words(lang).late : words(lang).due, { rs: rupees(fee), d: dayText(due, lang) });

/** The whole WhatsApp message. `stopped`: the last day a stopped shop was shown; `owes`: rupees still to be paid for it. */
export function feeMessage({ lang = "gu", name, fee, due, late, numbers, stopped = null, owes = 0 }) {
  const t = words(lang);
  const about = stopped ? fill(owes > 0 ? t.owes : t.off, { rs: rupees(owes), d: dayText(stopped, lang) }) : due ? dueLine(lang, { fee, due, late }) : "";
  return [fill(t.hello, { name }), resultLine(lang, numbers), about].filter(Boolean).join("\n\n");
}
