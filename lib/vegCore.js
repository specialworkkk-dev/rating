// Which products count as "vegetables & fruit" for the morning notification. Pure (no database).
//
// 1. The owner's choice always wins: a product with a type is used as that type.
// 2. A product with NO type, in a shop the admin marked as a vegetable shop, counts as vegetables (also products typed Grocery / Other there).
// 3. A product with NO type whose name is plainly a vegetable or fruit (tomato, aloo, टमाटर, ટામેટા ...) counts as vegetables.
// Words that usually mean a made or packed product (chips, juice, pickle ...) cancel rule 3, and colour-like words (orange, lemon, apple ...) are left out of the list on purpose.

const RAW = [
  // English
  "tomato tomatoes potato potatoes onion onions garlic ginger spinach cabbage cauliflower carrot carrots cucumber brinjal eggplant okra capsicum chilli chillies chili coriander peas beans pumpkin radish beetroot banana bananas mango mangoes papaya guava grapes pomegranate watermelon muskmelon pineapple strawberry strawberries kiwi vegetable vegetables veggies fruit fruits greens sabzi sabji shaak",
  // Hindi written in English letters
  "aloo pyaz pyaaz tamatar lahsun adrak palak methi gobi gobhi gajar kheera kakdi baingan bhindi mirch dhania pudina matar lauki doodhi kaddu mooli chukandar nimbu kela aam papita amrud angoor anar tarbooz santra mosambi",
  // Hindi
  "आलू प्याज टमाटर लहसुन अदरक पालक मेथी गोभी फूलगोभी पत्तागोभी गाजर खीरा बैंगन भिंडी मिर्च धनिया पुदीना मटर लौकी कद्दू मूली चुकंदर नींबू केला आम पपीता अमरूद अंगूर अनार तरबूज संतरा मौसमी सेब सब्जी सब्जियाँ सब्जियां फल फलों",
  // Gujarati
  "બટાકા બટેટા ડુંગળી ટામેટા લસણ આદુ પાલક મેથી કોબી ફુલાવર ગાજર કાકડી રીંગણ ભીંડા મરચાં મરચું ધાણા ફુદીનો વટાણા દૂધી કોળું મૂળા બીટ લીંબુ કેળા કેરી પપૈયું જામફળ દ્રાક્ષ દાડમ તરબૂચ નારંગી સફરજન શાકભાજી શાક ફળ ફળો",
];

const NOT_FRESH =
  "chips wafer wafers powder juice shake cake pickle achar sauce ketchup jam oil masala namkeen ice cream candy chocolate biscuit noodles soup paste puree flavour flavor perfume soap shampoo lotion toy toys cover case bag saree kurti shirt dress samosa samosas tikki paratha parotha bhujia puri vada wada burger pizza sandwich curry biryani thali chaat pakora pakoda bhaji fries roll kachori dosa idli bread pav cutlet tikka pulao meal combo समोसा टिक्की पराठा भुजिया पूरी वड़ा वडा बर्गर पिज़्ज़ा पिज्जा सैंडविच थाली चाट पकौड़ा पकोड़ा समोसे સમોસા ટિક્કી પરાઠા ભજિયા પુરી વડા બર્ગર પિઝા સેન્ડવિચ થાળી ચાટ";

// The Devanagari "nukta" dot is often left out when typing (प्याज़ / प्याज), so it is ignored on both sides.
const plain = (s) => s.toLowerCase().replace(/\u093c/g, "").normalize("NFC");
const words = (text) => plain(text).match(/[\p{L}\p{M}]+/gu) || [];
const VEG = new Set(RAW.flatMap((r) => words(r)));
const BLOCK = new Set(words(NOT_FRESH));

/** True when a product name is plainly a vegetable or fruit (and not a made / packed product). */
export function looksLikeVeg(name) {
  if (typeof name !== "string") return false;
  const ws = words(name);
  if (ws.some((w) => BLOCK.has(w))) return false;
  return ws.some((w) => VEG.has(w) || (/^[a-z]+$/.test(w) && w.length > 3 && (VEG.has(w.replace(/e?s$/, "")) || VEG.has(`${w}s`))));
}

const LOOSE = new Set(["", "grocery", "other"]);

/**
 * The type a product counts as for notifications. `deal`: { category, name }; `shopVeg`: the admin marked the shop as a vegetable shop.
 * Returns the owner's type, "vegetables", or null (nothing known).
 */
export function notifyCategory(deal, shopVeg = false) {
  const own = deal?.category || "";
  if (own && !(shopVeg && LOOSE.has(own))) return own;
  if (shopVeg) return "vegetables";
  return looksLikeVeg(deal?.name) ? "vegetables" : null;
}
