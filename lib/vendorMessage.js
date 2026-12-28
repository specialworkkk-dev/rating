// The message the admin sends a new lari wala (hand cart, small shop) so they can open their products page: the link, the password,
// and a phone number to call if they forget it. Written in English, Hindi and Gujarati. Pure, so tests and the browser can use it.

export const VENDOR_LANGS = [
  { id: "gu", label: "ગુજરાતી" },
  { id: "hi", label: "हिंदी" },
  { id: "en", label: "English" },
];

const TEXT = {
  en: {
    hello: "Hello! Your shop *{name}* is now on Nearby Deals.",
    step1: "1. Open this link:",
    step2: "2. Type this password:",
    step3: "3. Add today's offers: a photo and the new price.",
    keep: "Keep the password safe.",
    help: "If you forget it, call: {phone}",
  },
  hi: {
    hello: "नमस्ते! आपकी दुकान *{name}* अब Nearby Deals पर है।",
    step1: "1. यह लिंक खोलें:",
    step2: "2. यह पासवर्ड डालें:",
    step3: "3. आज के ऑफ़र जोड़ें: फ़ोटो और नई क़ीमत।",
    keep: "पासवर्ड संभालकर रखें।",
    help: "भूल जाएँ तो इस नंबर पर फ़ोन करें: {phone}",
  },
  gu: {
    hello: "નમસ્તે! તમારી દુકાન *{name}* હવે Nearby Deals પર છે.",
    step1: "1. આ લિંક ખોલો:",
    step2: "2. આ પાસવર્ડ નાખો:",
    step3: "3. આજની ઑફર ઉમેરો: ફોટો અને નવી કિંમત.",
    keep: "પાસવર્ડ સાચવીને રાખો.",
    help: "ભૂલી જાઓ તો આ નંબર પર ફોન કરો: {phone}",
  },
};

/** The message text. `help` (a phone number) is optional: without it the last line is left out. */
export function vendorMessage({ lang = "gu", shopName, link, password, help = "" }) {
  const t = TEXT[lang] || TEXT.gu;
  const lines = [t.hello.replace("{name}", shopName), "", t.step1, link, "", t.step2, password, "", t.step3, "", t.keep];
  if (help) lines.push(t.help.replace("{phone}", help));
  return lines.join("\n");
}

/** Digits of an Indian number for wa.me ("+91 98765 43210" or "9876543210" → "919876543210"), or "" when there is no usable number. */
export function whatsappDigits(phone) {
  const d = String(phone || "").replace(/\D/g, "");
  if (d.length === 10 && /^[6-9]/.test(d)) return `91${d}`;
  if (d.length === 12 && d.startsWith("91")) return d;
  return "";
}

/** A link that opens WhatsApp with the text ready: to the vendor's number when it is known, else WhatsApp asks whom to send it to. */
export function whatsappLink(phone, text) {
  const d = whatsappDigits(phone);
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}
