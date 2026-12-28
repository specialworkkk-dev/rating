// A guess at a product's category from the name the vendor typed, so a hand-cart owner who skips the category still gets the right one
// with a single tap. It only SUGGESTS (the vendor taps to accept); it is not used for customer search. Names are matched as whole words
// in English, Hinglish, Hindi and Gujarati. Pure, so tests can use it.

const WORDS = {
  vegetables: "tomato tamatar potato aloo onion pyaz pyaaj kanda bhindi okra gobi cauliflower cabbage palak spinach mirchi chilli lemon nimbu brinjal baingan ringan capsicum carrot gajar peas matar sabji sabzi shak shaak vegetable vegetables fruit fruits banana kela apple seb mango aam grapes angoor orange santra papaya papita watermelon tarbooz coriander dhania ginger adrak garlic lahsun " +
    "टमाटर आलू प्याज़ प्याज भिंडी गोभी पत्तागोभी पालक मिर्च नींबू बैंगन शिमला गाजर मटर सब्ज़ी सब्जी फल केला सेब आम अंगूर संतरा पपीता तरबूज धनिया अदरक लहसुन " +
    "ટામેટા ટમેટા બટાકા ડુંગળી ભીંડા ફુલાવર કોબી પાલક મરચા લીંબુ રીંગણ કેપ્સિકમ ગાજર વટાણા શાક શાકભાજી ફળ કેળા સફરજન કેરી દ્રાક્ષ સંતરા પપૈયા તરબૂચ કોથમીર આદુ લસણ",
  footwear: "shoe shoes chappal chappals slipper slippers sandal sandals juta jute jutti sneaker sneakers sport sports boot boots heel heels flipflop footwear " + "जूता जूते जूती चप्पल सैंडल स्लीपर बूट " + "જૂતા જૂતું ચંપલ સેન્ડલ બૂટ સ્લીપર",
  bags: "bag bags purse purses handbag handbags wallet wallets backpack pouch clutch sling tote " + "बैग पर्स बटुआ थैला " + "બેગ પર્સ થેલો",
  jewellery: "jewellery jewelry necklace earring earrings bangle bangles ring rings jhumka jhumki chain bracelet anklet payal pendant mangalsutra nosepin " + "हार झुमका झुमकी चूड़ी चूड़ियाँ अंगूठी कंगन पायल मंगलसूत्र " + "હાર ઝૂમખા ઝુમકા બંગડી વીંટી પાયલ કંગન ચેઇન",
  fashion: "kurti kurta saree sari shirt tshirt t-shirt jeans dress top lehenga dupatta suit salwar pant pants trousers legging leggings shorts frock jacket sweater shawl blouse cloth clothes kapda kapde towel bedsheet " + "कुर्ती कुर्ता साड़ी शर्ट जींस ड्रेस टॉप लहंगा दुपट्टा सूट सलवार पैंट कपड़े कपड़ा " + "કુર્તી કુર્તા સાડી શર્ટ જીન્સ ડ્રેસ ટોપ લહેંગા દુપટ્ટા સૂટ સલવાર પેન્ટ કપડાં",
  grocery: "rice atta aata flour dal daal oil sugar salt tea masala spices ghee pulses wheat besan rava sooji poha maggi biscuit biscuits " + "चावल आटा दाल तेल चीनी नमक चाय मसाला घी बेसन सूजी पोहा बिस्कुट " + "ચોખા લોટ દાળ તેલ ખાંડ મીઠું ચા મસાલો ઘી બેસન રવો પૌઆ બિસ્કિટ",
  sweets: "sweet sweets mithai cake pastry bakery ladoo laddu barfi jalebi halwa gulab jamun rasgulla chocolate bread " + "मिठाई केक पेस्ट्री लड्डू बर्फी जलेबी हलवा गुलाब जामुन रसगुल्ला चॉकलेट ब्रेड " + "મીઠાઈ કેક પેસ્ટ્રી લાડુ બરફી જલેબી હલવો ગુલાબ જાંબુ રસગુલ્લા ચોકલેટ બ્રેડ",
  food: "pizza burger sandwich samosa kachori pav vada dosa idli thali chaat pani puri bhel fafda dhokla khaman snack snacks tiffin lunch dinner meal juice shake " + "पिज़्ज़ा बर्गर सैंडविच समोसा कचौरी पाव वड़ा डोसा इडली थाली चाट पानी पूरी भेल ढोकला नाश्ता जूस " + "પિઝા બર્ગર સેન્ડવિચ સમોસા કચોરી પાવ વડા ઢોસા ઈડલી થાળી ચાટ પાણી પૂરી ભેળ ફાફડા ઢોકળા ખમણ નાસ્તો જ્યુસ",
  electronics: "mobile phone charger cable earphone earphones headphone headphones speaker bulb led fan tv watch battery powerbank " + "मोबाइल फोन चार्जर केबल इयरफोन हेडफोन स्पीकर बल्ब पंखा घड़ी बैटरी " + "મોબાઇલ ફોન ચાર્જર કેબલ ઇયરફોન હેડફોન સ્પીકર બલ્બ પંખો ઘડિયાળ બેટરી",
  beauty: "cream lipstick shampoo soap perfume makeup facewash kajal nailpolish mehndi mehendi hair oil " + "क्रीम लिपस्टिक शैंपू साबुन परफ्यूम मेकअप काजल मेहंदी " + "ક્રીમ લિપસ્ટિક શેમ્પૂ સાબુ પરફ્યુમ મેકઅપ કાજલ મહેંદી",
  home: "utensil utensils bucket mug plate plates glass bottle cooker pan tawa mat broom curtain pillow " + "बर्तन बाल्टी मग प्लेट गिलास बोतल कुकर तवा झाड़ू परदा तकिया " + "વાસણ ડોલ મગ પ્લેટ ગ્લાસ બોટલ કૂકર તવો સાવરણી પડદો ઓશીકું",
  kids: "toy toys doll teddy game games kids baby diaper " + "खिलौना खिलौने गुड़िया टेडी बच्चों " + "રમકડું રમકડાં ઢીંગલી ટેડી બાળકો",
  health: "medicine tablet syrup bandage mask sanitizer vitamin " + "दवा टैबलेट सिरप पट्टी मास्क सैनिटाइज़र " + "દવા ટેબલેટ સિરપ પાટો માસ્ક સેનિટાઇઝર",
};

const INDEX = new Map();
for (const [cat, list] of Object.entries(WORDS)) for (const w of list.split(/\s+/)) if (w && !INDEX.has(w)) INDEX.set(w, cat);

/**
 * The category for a product name, or "". With `newChips` off, footwear, bags and jewellery are folded back into "fashion"
 * (those chips are not offered yet).
 */
export function suggestCategory(name, newChips = false) {
  const words = String(name || "")
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}-]+/u)
    .filter(Boolean);
  for (const w of words) {
    const cat = INDEX.get(w) || INDEX.get(w.replace(/es$/, "")) || INDEX.get(w.replace(/s$/, "")) || INDEX.get(w.replace(/-/g, ""));
    if (cat) return !newChips && ["footwear", "bags", "jewellery"].includes(cat) ? "fashion" : cat;
  }
  return "";
}
