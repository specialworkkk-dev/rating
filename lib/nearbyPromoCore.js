// Words for the Nearby Deals advertisement picture and the WhatsApp message (English, Hindi, Gujarati). Pure.

export const PROMO_LANGS = [
  { key: "en", label: "English" },
  { key: "hi", label: "हिन्दी" },
  { key: "gu", label: "ગુજરાતી" },
];

const W = {
  en: {
    head: "Discounts from shops near you",
    headShop: "{name}: today’s discounts",
    sub: "See today’s offers, get directions and call the shop.",
    chips: ["📍 Shops near you", "🏷️ Today’s discounts", "📞 Directions & call"],
    scan: "Scan to open",
    foot: "Free · No login · Works on any phone",
    msg: "🏷️ Discounts from shops near you! See today’s offers, get directions or call the shop. Free, no login:",
    msgShop: "🏷️ {name}: today’s discounts! See the offers, get directions or call the shop. Free, no login:",
  },
  hi: {
    head: "आपके पास की दुकानों की छूट",
    headShop: "{name} की आज की छूट",
    sub: "आज के डिस्काउंट देखें, रास्ता पाएं, दुकान को कॉल करें।",
    chips: ["📍 आपके पास की दुकानें", "🏷️ आज की छूट", "📞 रास्ता और कॉल"],
    scan: "खोलने के लिए स्कैन करें",
    foot: "फ्री · लॉगिन नहीं · हर फोन पर चलता है",
    msg: "🏷️ आपके पास की दुकानों की छूट! आज के ऑफर देखें, रास्ता पाएं या दुकान को कॉल करें। फ्री, लॉगिन नहीं:",
    msgShop: "🏷️ {name} की आज की छूट! ऑफर देखें, रास्ता पाएं या दुकान को कॉल करें। फ्री, लॉगिन नहीं:",
  },
  gu: {
    head: "તમારી આસપાસની દુકાનોની છૂટ",
    headShop: "{name}ની આજની છૂટ",
    sub: "આજના ડિસ્કાઉન્ટ જુઓ, રસ્તો મેળવો, દુકાનને કૉલ કરો.",
    chips: ["📍 તમારી નજીકની દુકાનો", "🏷️ આજની છૂટ", "📞 રસ્તો અને કૉલ"],
    scan: "ખોલવા માટે સ્કેન કરો",
    foot: "ફ્રી · લૉગિન નહીં · દરેક ફોન પર ચાલે",
    msg: "🏷️ તમારી આસપાસની દુકાનોની છૂટ! આજના ઑફર જુઓ, રસ્તો મેળવો કે દુકાનને કૉલ કરો. ફ્રી, લૉગિન નહીં:",
    msgShop: "🏷️ {name}ની આજની છૂટ! ઑફર જુઓ, રસ્તો મેળવો કે દુકાનને કૉલ કરો. ફ્રી, લૉગિન નહીં:",
  },
};

export const PROMO_THEMES = {
  sky: { label: "Blue", stops: ["#0c4a6e", "#0369a1", "#0ea5e9"], accent: "#fde047", dark: "#0c4a6e" },
  sunset: { label: "Sunset", stops: ["#9f1239", "#e11d48", "#f97316"], accent: "#fef08a", dark: "#7f1d1d" },
  green: { label: "Green", stops: ["#064e3b", "#047857", "#10b981"], accent: "#fde68a", dark: "#064e3b" },
  night: { label: "Night", stops: ["#1e1b4b", "#4338ca", "#7c3aed"], accent: "#fbbf24", dark: "#1e1b4b" },
};

export const PROMO_SHAPES = {
  square: { w: 1080, h: 1080, label: "Square", hint: "WhatsApp, Instagram post" },
  story: { w: 1080, h: 1920, label: "Tall", hint: "WhatsApp status, Instagram story" },
  poster: { w: 1654, h: 2339, label: "Print (A4)", hint: "Poster for a shop wall" },
  wide: { w: 1200, h: 630, label: "Wide", hint: "Facebook, Telegram" },
};

const fill = (t, name) => t.replaceAll("{name}", name);

/** The default words for a language, for the whole app (shop = null) or for one shop ({ name, area }). */
export function promoWords(lang, shop = null) {
  const t = W[lang] || W.en;
  return {
    headline: shop ? fill(t.headShop, shop.name) : t.head,
    sub: t.sub,
    chips: t.chips,
    scan: t.scan,
    foot: t.foot,
    message: shop ? fill(t.msgShop, shop.name) : t.msg,
  };
}

export const NEARBY_PATH = "/nearby";
export const nearbyUrl = (origin, slug = null) => `${origin}${slug ? `${NEARBY_PATH}/shop/${slug}` : NEARBY_PATH}`;
/** The link as shown on the picture: no https://, no trailing slash. */
export const shortLink = (url) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");
