// Ready-made offers owners can tap and edit. Kept generic (no business
// claims), and never about ratings or reviews.
export const OFFER_TEMPLATES = [
  { id: "weekend", label: "🎉 Weekend special", text: "🎉 Weekend special! 15% off on everything this Saturday & Sunday. See you soon! 😊", hi: { label: "🎉 वीकेंड ऑफर", text: "🎉 वीकेंड स्पेशल! शनिवार और रविवार को सब कुछ पर 15% छूट। जल्दी आइए! 😊" }, gu: { label: "🎉 વીકેન્ડ ઓફર", text: "🎉 વીકેન્ડ સ્પેશિયલ! શનિવાર અને રવિવારે બધી વસ્તુ પર 15% છૂટ. જલ્દી આવો! 😊" } },
  { id: "happyhours", label: "☕ Happy hours", text: "☕ Happy hours today 4–6 pm: buy 1, get 1 free! ⏰ Don’t miss it.", hi: { label: "☕ हैप्पी आवर्स", text: "☕ आज शाम 4–6 बजे हैप्पी आवर्स: एक लें, एक मुफ़्त! ⏰ मौका न चूकें।" }, gu: { label: "☕ હેપી અવર્સ", text: "☕ આજે સાંજે 4–6 વાગ્યે હેપી અવર્સ: એક લો, એક મફત! ⏰ તક ચૂકશો નહીં." } },
  { id: "newarrival", label: "🆕 New arrival", text: "🆕 New arrivals just landed! Come and see them first ✨", hi: { label: "🆕 नया माल", text: "🆕 नया माल आ गया है! सबसे पहले आकर देखिए ✨" }, gu: { label: "🆕 નવો માલ", text: "🆕 નવો માલ આવી ગયો છે! સૌથી પહેલા આવીને જુઓ ✨" } },
  { id: "flash", label: "💥 Flash sale", text: "💥 Flash sale! 20% off today only. Hurry, ends tonight ⏰", hi: { label: "💥 फ्लैश सेल", text: "💥 फ्लैश सेल! आज ही 20% छूट। जल्दी करें, आज रात खत्म ⏰" }, gu: { label: "💥 ફ્લેશ સેલ", text: "💥 ફ્લેશ સેલ! આજે જ 20% છૂટ. ઉતાવળ કરો, આજ રાત્રે પૂરું ⏰" } },
  { id: "bogo", label: "🛍️ Buy 1 Get 1", text: "🛍️ Buy 1, get 1 free on selected items this week! 🔥", hi: { label: "🛍️ एक लो, एक मुफ़्त", text: "🛍️ इस हफ्ते चुनी हुई चीज़ों पर एक लें, एक मुफ़्त पाएं! 🔥" }, gu: { label: "🛍️ એક લો, એક મફત", text: "🛍️ આ અઠવાડિયે પસંદ કરેલી વસ્તુઓ પર એક લો, એક મફત મેળવો! 🔥" } },
  { id: "diwali", label: "🪔 Diwali", text: "🪔 Happy Diwali! Festive offer: 20% off on all orders this week. 🎁✨", hi: { label: "🪔 दिवाली", text: "🪔 दिवाली की शुभकामनाएं! इस हफ्ते सभी ऑर्डर पर 20% छूट। 🎁✨" }, gu: { label: "🪔 દિવાળી", text: "🪔 દિવાળીની શુભકામનાઓ! આ અઠવાડિયે બધા ઓર્ડર પર 20% છૂટ. 🎁✨" } },
  { id: "navratri", label: "🪔 Navratri", text: "🪔 Navratri special! Special festive prices all 9 days. 🌸", hi: { label: "🪔 नवरात्रि", text: "🪔 नवरात्रि स्पेशल! नौ दिन खास त्योहार के दाम। 🌸" }, gu: { label: "🪔 નવરાત્રિ", text: "🪔 નવરાત્રિ સ્પેશિયલ! નવે દિવસ ખાસ તહેવારના ભાવ. 🌸" } },
  { id: "holi", label: "🎨 Holi", text: "🎨 Happy Holi! Colourful deals: 15% off till Holi. 🌈" },
  { id: "rakhi", label: "🎀 Raksha Bandhan", text: "🎀 Raksha Bandhan special! Gift packs with 10% off this week. 🎁" },
  { id: "eid", label: "🌙 Eid", text: "🌙 Eid Mubarak! Special festive offers all week. ✨" },
  { id: "christmas", label: "🎄 Christmas", text: "🎄 Merry Christmas! Festive treats with 15% off till 25 Dec. 🎅" },
  { id: "newyear", label: "🎆 New Year", text: "🎆 Happy New Year! Start the year with 20% off. 🥳" },
  { id: "sankranti", label: "🪁 Sankranti / Pongal", text: "🪁 Happy Sankranti! Festive special prices this week. 🌾" },
  { id: "national", label: "🇮🇳 National holiday", text: "🇮🇳 Celebrate with us! Special holiday offer: 10% off today. 🎉" },
  { id: "valentine", label: "❤️ Valentine’s", text: "❤️ Valentine’s special! Treats for two at a special price. 💝" },
  { id: "festival", label: "✨ Festival", text: "✨ Festival special! Celebrate with our festive offers this week. 🎉" },
  { id: "monsoon", label: "🌧️ Monsoon", text: "🌧️ Monsoon special! Hot favourites at 10% off on rainy days. ☕", hi: { label: "🌧️ बारिश", text: "🌧️ बारिश स्पेशल! बारिश के दिनों में गरमागरम पसंदीदा चीज़ों पर 10% छूट। ☕" }, gu: { label: "🌧️ ચોમાસું", text: "🌧️ ચોમાસા સ્પેશિયલ! વરસાદના દિવસોમાં ગરમાગરમ મનપસંદ વસ્તુઓ પર 10% છૂટ. ☕" } },
];

/** A ready-made offer in the owner's language (Hindi / Gujarati where we have it, else English). */
export const localTemplate = (t, lang) => ({ id: t.id, label: t[lang]?.label || t.label, text: t[lang]?.text || t.text, local: Boolean(t[lang]) });

export const templateById = (id) => OFFER_TEMPLATES.find((t) => t.id === id) || null;

const SKIP = ["THE", "AND", "FOR", "OFF", "ALL", "GET", "NEW", "YOU", "OUR", "THIS", "WITH", "FROM", "HAPPY", "SPECIAL"];

/** The word part of a counter code, from the offer text: "🪔 Happy Diwali! …" → "DIWALI". */
export function offerCodeWord(text) {
  const words = String(text || "").toUpperCase().match(/[A-Z]{3,}/g) || [];
  return (words.find((w) => !SKIP.includes(w)) || "OFFER").slice(0, 8);
}

/** A counter code like "DIWALI-4821". */
export const makeOfferCode = (text, digits = String(Math.floor(1000 + Math.random() * 9000))) => `${offerCodeWord(text)}-${digits}`;
