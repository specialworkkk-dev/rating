// "Tomato 1 kilo 30 rupees" → the boxes of "Add a product" (components/SpeakProduct.jsx). Plain rules, no AI, in English, Hindi, Gujarati and
// Hinglish. Pure, so tests can use it. It only fills boxes: the owner looks at them and presses "Add product". What is not understood as a price
// stays in the name, where it can be seen; nothing said is dropped silently except the words around a price ("rupees", "old price").
import { asciiDigits, DEAL_NAME_MAX } from "./dealsCore.js";

/** One spelling: small letters, and the same Hindi word written with or without its dots. */
const key = (w) => w.toLowerCase().normalize("NFD").replace(/[\u093C\u200c\u200d]/g, "").replace(/\u0901/g, "\u0902").normalize("NFC").replace(/^[.,()"“”-]+|[.,()"“”-]+$/g, "");
const set = (text) => new Set(text.split(/\s+/).map(key));

// ---- numbers in words ----
const ONES = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty";
const HI = "एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे";
const GU = "એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ દસ અગિયાર બાર તેર ચૌદ પંદર સોળ સત્તર અઢાર ઓગણીસ વીસ એકવીસ બાવીસ ત્રેવીસ ચોવીસ પચ્ચીસ છવ્વીસ સત્તાવીસ અઠ્ઠાવીસ ઓગણત્રીસ ત્રીસ એકત્રીસ બત્રીસ તેત્રીસ ચોત્રીસ પાંત્રીસ છત્રીસ સાડત્રીસ આડત્રીસ ઓગણચાલીસ ચાલીસ એકતાલીસ બેતાલીસ ત્રેતાલીસ ચુંમાલીસ પિસ્તાલીસ છેતાલીસ સુડતાલીસ અડતાલીસ ઓગણપચાસ પચાસ એકાવન બાવન ત્રેપન ચોપન પંચાવન છપ્પન સત્તાવન અઠ્ઠાવન ઓગણસાઠ સાઠ એકસઠ બાસઠ ત્રેસઠ ચોસઠ પાંસઠ છાસઠ સડસઠ અડસઠ ઓગણોસિત્તેર સિત્તેર ઇકોતેર બોતેર તોતેર ચુંમોતેર પંચોતેર છોતેર સિત્યોતેર ઇઠ્યોતેર ઓગણાએંસી એંસી એક્યાસી બ્યાસી ત્ર્યાસી ચોર્યાસી પંચાસી છ્યાસી સત્યાસી અઠ્યાસી નેવ્યાસી નેવું એકાણું બાણું ત્રાણું ચોરાણું પંચાણું છન્નું સત્તાણું અઠ્ઠાણું નવ્વાણું";
const MORE = {
  thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  ek: 1, teen: 3, paanch: 5, panch: 5, saat: 7, aath: 8, nau: 9, das: 10, dus: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, bis: 20, pachees: 25, pachis: 25, pacchis: 25, tees: 30, tis: 30, paintees: 35, paintis: 35, chalis: 40, chalees: 40, paintalis: 45, pachas: 50, pachaas: 50, pachpan: 55, saath: 60, sath: 60, sattar: 70, pachhattar: 75, pachattar: 75, assi: 80, nabbe: 90, vis: 20, tris: 30, chalish: 40,
  "छः": 6, "छे": 6, "छ": 6, "पन्द्रह": 15, "उन्तीस": 29, "अठ्ठाईस": 28, "अठाईस": 28, "सत्ताइस": 27, "बाइस": 22, "तेइस": 23, "नव्वे": 90,
  "દશ": 10, "પચીસ": 25, "પચ્ચાસ": 50, "એંશી": 80, "નેવુ": 90, "દોઢસો": 150, "બસો": 200, "અઢીસો": 250, "ત્રણસો": 300, "ચારસો": 400, "પાંચસો": 500, "છસો": 600, "સાતસો": 700, "આઠસો": 800, "નવસો": 900,
};
const SMALL = new Map();
for (const list of [ONES, HI, GU]) list.split(" ").forEach((w, i) => SMALL.set(key(w), i + 1));
for (const [w, n] of Object.entries(MORE)) SMALL.set(key(w), n);
const EN_TENS = set("twenty thirty forty fourty fifty sixty seventy eighty ninety");
const EN_ONES = new Set(ONES.split(" ").slice(0, 9));
const EN_NUM = new Set([...ONES.split(" "), ...EN_TENS]);
const SCALE = new Map([["hundred", 100], ["thousand", 1000], ["sau", 100], ["hazar", 1000], ["hazaar", 1000], ["hajar", 1000], ["सौ", 100], ["हज़ार", 1000], ["સો", 100], ["હજાર", 1000], ["lakh", 100000], ["लाख", 100000], ["લાખ", 100000]].map(([w, n]) => [key(w), n]));
const ALONE = new Map([["डेढ़", 1.5], ["ढाई", 2.5], ["દોઢ", 1.5], ["અઢી", 2.5], ["dedh", 1.5], ["dhai", 2.5]].map(([w, n]) => [key(w), n])); // "डेढ़ सौ": 150
const PART = new Map([["साढ़े", 0.5], ["સાડા", 0.5], ["saadhe", 0.5], ["sadhe", 0.5], ["सवा", 0.25], ["સવા", 0.25], ["sava", 0.25], ["पौने", -0.25], ["પોણા", -0.25], ["paune", -0.25]].map(([w, n]) => [key(w), n])); // "साढ़े तीन सौ": 350

// ---- the words around a number ----
const RUPEES = set("₹ rs rupee rupees rupaye rupay rupaiya rupiya rupya rupye inr रुपये रुपए रुपया रूपये रूपए रूपया रुपे रुपयों रु રૂપિયા રૂપિયો રૂપિયે રૂપીયા રુપિયા રૂ");
const UNITS = set("kg kgs kilo kilos kilogram kilograms gram grams gm gms g litre litres liter liters ltr l ml piece pieces pcs pc pack packs packet packets dozen dozens darjan box boxes bottle bottles plate plates meter meters metre metres inch pair pairs bunch nos feet person persons month months year years in किलो किलोग्राम ग्राम लीटर लिटर मिलीलीटर पीस पैकेट पैक दर्जन प्लेट डब्बा डब्बे डिब्बा डिब्बे बोतल जोड़ी जोड़ा मीटर पाव नग इंच કિલો કિલોગ્રામ ગ્રામ લિટર લીટર મિલી નંગ પીસ પેકેટ પેક ડઝન પ્લેટ ડબ્બો ડબ્બા બોટલ જોડી જોડ મીટર ઇંચ");
const SIZES = set("size number no of model साइज़ साइज नंबर नम्बर का સાઇઝ નંબર"); // "size 40", "pack of 3": not a price
const PERCENT = set("% percent percentage परसेंट प्रतिशत फीसदी पर्सेंट ટકા પરસેન્ટ ટકાની");
const OFF = set("off discount less chhoot chhut chut छूट डिस्काउंट ऑफ कम છૂટ ડિસ્કાઉન્ટ વળતર ઓફ");
const WAS = set("old was mrp before earlier original actual regular instead from purana purani purane pehle pahle पुराना पुरानी पुराने पहले एमआरपी असली જૂની જૂનો જૂના જૂનું પહેલા પહેલાં એમઆરપી અસલ");
const NOW = set("now new offer only just to sale selling ab nayi naya naye sirf अब नई नया नए नयी सिर्फ केवल ऑफर હવે નવી નવો નવા નવું માત્ર ફક્ત ઓફર");
const PRICE = set("price rate cost priced kimat keemat daam dam bhav कीमत क़ीमत दाम भाव रेट प्राइस કિંમત ભાવ દર દામ રેટ");
const LINK = set("is are was of for at the and ka ki ke ko mein me hai tha thi थी था थे है का की के को में से હતી હતો હતું છે નો ની નું ના માં"); // small words that belong to a price only when they stand next to one
const PLACE_OF = set("jagah badle bajay जगह बदले बजाय જગ્યાએ બદલે"); // "40 की जगह 30": 40 is the old one
const WALA = set("wala wali wale वाला वाली वाले વાળું વાળો વાળી વાળા"); // "200 रुपये वाला 150 में"
const PAISE = set("paise paisa पैसे पैसा પૈસા");
const OF = set("ka ke ki का के की ના નો ની નું"); // "10 ka 2": two for ₹10
const IN = set("mein me में માં"); // "200 ka 150 mein": now 150
const TO = new Set([...OF, ...WALA, ...set("to se से થી")]); // "500 to 400"
const EACH = set("per a each har हर दर પ્રતિ प्रति"); // "20 per kilo"
const A_FEW = 12; // "10 ka 2" up to "ka 12": that many pieces, not a price
const GONE_AT_ENDS = new Set([...LINK, ...set("with - , & then है")]);

const tidy = (text) =>
  asciiDigits(String(text || "").normalize("NFC"))
    .replace(/(\d),(?=\d{2,3}(\D|$))/g, "$1")
    .replace(/(\d),(?=\d{2},\d{3})/g, "$1")
    .replace(/(\d)\s*\/\s*-/g, "$1 ₹< ")
    .replace(/(₹|(?<![\p{L}\p{M}])(?:rs|रु|રૂ)\.?)\s*(?=\d)/giu, " ₹> ") // before its number
    .replace(/(\d)\s*(₹(?!>|<)|(?:rs|रु|રૂ)\.?(?![\p{L}\p{M}]))/giu, "$1 ₹< ") // after it
    .replace(/(\d)(?=(?:rupees?|रुपये|रुपए|રૂપિયા))/giu, "$1 ")
    .replace(/(\d|rupees?|\brs|रुपये|रुपए|રૂપિયા|₹<)\s*\/\s*(?=\p{L})/giu, "$1 per ") // "30/kg"
    .replace(/(\d)\s*%/g, "$1 % ")
    .replace(/[.,!?;:।॥"“”]+(?=\s|$)/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The number that begins at token `i`: { value, end, words (said in words, not digits) } or null. */
function numberAt(t, i) {
  let at = i;
  let total = 0;
  let cur = null;
  let scale = Infinity; // the last one used: a smaller one may follow ("two thousand five hundred")
  let words = false;
  let part = 0;
  if (PART.has(t[at]?.k)) {
    const next = t[at + 1]?.k;
    if (!SCALE.has(next) && !(SMALL.has(next) && SCALE.has(t[at + 2]?.k))) return null; // "सवा किलो" is an amount, left as it is
    part = PART.get(t[at].k);
    words = true;
    at++;
  }
  for (; at < t.length; at++) {
    const { k } = t[at];
    if (SCALE.has(k) && SCALE.get(k) < scale) {
      if (cur == null && total) break;
      scale = SCALE.get(k);
      total += ((cur ?? 1) + part) * scale;
      part = 0;
      cur = null;
      words = true;
    } else if (/^\d+(\.\d+)?$/.test(k)) {
      if (cur != null || Number(k) >= scale) break;
      cur = Number(k);
    } else if (SMALL.has(k)) {
      const n = SMALL.get(k);
      if (cur == null) {
        if (n >= scale) break;
        cur = n;
      } else if (EN_ONES.has(k) && EN_TENS.has(t[at - 1].k)) cur += n; // "forty five"
      else if (at === i + 1 && EN_ONES.has(t[i].k) && EN_NUM.has(k) && n >= 10) cur = cur * 100 + n; // "one fifty": 150
      else break;
      words = true;
    } else if (ALONE.has(k) && cur == null && SCALE.has(t[at + 1]?.k)) {
      cur = ALONE.get(k);
      words = true;
    } else if (k === "and" && scale < Infinity && cur == null && SMALL.has(t[at + 1]?.k)) continue;
    else break;
  }
  return at > i && (cur != null || total) ? { value: Math.round((total + (cur || 0)) * 100) / 100, end: at, words } : null;
}

/** The name from the words that are left: no loose "for" or "की" at its ends, a capital in front, and no longer than the box takes. */
function nameFrom(words) {
  const list = [...words];
  while (list.length && GONE_AT_ENDS.has(list[0].k)) list.shift();
  while (list.length && GONE_AT_ENDS.has(list[list.length - 1].k)) list.pop();
  let out = list.map((x) => x.raw).join(" ");
  if (out.length > DEAL_NAME_MAX) {
    const cut = out.slice(0, DEAL_NAME_MAX + 1);
    out = cut.includes(" ") ? cut.slice(0, cut.lastIndexOf(" ")) : out.slice(0, DEAL_NAME_MAX);
  }
  if (!/\p{L}/u.test(out) || out.length < 2) return "";
  return /^\p{Ll}+(\s|$)/u.test(out) ? out[0].toUpperCase() + out.slice(1) : out; // (not "iPhone")
}

/**
 * What an owner said about one product: { name, oldPrice, newPrice, percent }, each "" when it was not said. With two prices, "old", "MRP",
 * "की जगह"... say which is which, and without such a word the bigger one is the old one.
 */
export function spokenProduct(text) {
  const t = tidy(text).split(" ").filter(Boolean).map((raw) => ({ raw, k: raw === "₹>" || raw === "₹<" ? raw : key(raw) }));
  const used = new Set();
  const isRupees = (k) => k === "₹<" || RUPEES.has(k);
  const found = [];
  for (let i = 0; i < t.length; ) {
    const n = numberAt(t, i);
    if (!n) {
      i++;
      continue;
    }
    const g = { from: i, to: n.end, value: n.value, words: n.words, kind: "bare" };
    const before = t[i - 1]?.k;
    const after = t[n.end]?.k;
    if (PERCENT.has(after)) Object.assign(g, { kind: "percent", to: n.end + 1 });
    else if (before === "₹>") Object.assign(g, { kind: "price", from: i - 1, to: isRupees(after) ? n.end + 1 : n.end });
    else if (after !== undefined && isRupees(after)) Object.assign(g, { kind: "price", to: n.end + 1 });
    else if (UNITS.has(after) || SIZES.has(before)) g.kind = "amount";
    if (g.kind === "price") {
      const small = numberAt(t, g.to);
      if (small && small.value < 100 && PAISE.has(t[small.end]?.k)) Object.assign(g, { value: g.value + small.value / 100, to: small.end + 1 }); // "30 rupees 50 paise"
    }
    found.push(g);
    i = Math.max(n.end, g.to);
  }

  // Two figures with one small word between them, and figures without "rupees" that can only be the price.
  const ends = (at) => t.slice(at).every((x) => LINK.has(x.k) || x.k === "only");
  const said = found.some((g) => g.kind === "price");
  found.forEach((g, n) => {
    const next = found[n + 1];
    const word = t[g.to]?.k;
    if (g.kind !== "bare" && !(g.kind === "price" && WALA.has(word))) return;
    if (next && next.from === g.to + 1 && TO.has(word) && (next.kind === "price" || (next.kind === "bare" && ends(next.to)))) {
      const few = next.kind === "bare" && OF.has(word) && !IN.has(t[next.to]?.k) && (next.value <= A_FEW || next.value >= g.value);
      if (few && !said) (g.kind = "price"), (next.kind = "amount");
      else if (!few && g.value > next.value) {
        Object.assign(g, { kind: "price", is: "old" });
        Object.assign(next, { kind: "price", is: "new" });
        used.add(g.to);
      }
    } else if (said || g.kind !== "bare") return;
    else if ((EACH.has(word) || OF.has(word)) && UNITS.has(t[g.to + 1]?.k)) g.kind = "price"; // "20 per kilo"
    else if (next?.kind === "percent" && next.from === g.to && !found[n + 2]) g.kind = "price"; // "500 20% off"
  });

  // The words next to a price say whether it is the old or the new one.
  for (const g of found) {
    if (g.kind === "amount") continue;
    let a = g.from;
    let marked = false;
    while (a > 0 && !used.has(a - 1)) {
      const k = t[a - 1].k;
      if (WAS.has(k) && g.is !== "new" && k !== "was") (g.is = "old"), (marked = true);
      else if (k === "was" && !g.is) (g.is = "old"), (marked = true);
      else if (NOW.has(k) && g.is !== "old") (g.is = "new"), (marked = true);
      else if (PRICE.has(k) || isRupees(k)) marked = true;
      else if (!LINK.has(k) && k !== "only") break;
      a--;
    }
    let b = g.to;
    if (g.kind === "percent") while (OFF.has(t[b]?.k) || (LINK.has(t[b]?.k) && OFF.has(t[b + 1]?.k))) b++;
    else {
      const link = LINK.has(t[b]?.k) ? 1 : 0;
      if (PLACE_OF.has(t[b + link]?.k) || (g.kind === "price" && !g.is && WALA.has(t[b + link]?.k))) (g.is = "old"), (b += link + 1);
      else if (OFF.has(t[b + link]?.k) && g.kind === "price") (g.kind = "less"), (b += link + 1);
      else if (g.kind === "price" || g.is) while (LINK.has(t[b]?.k) || t[b]?.k === "only") b++;
    }
    Object.assign(g, { a, b, marked });
    if (g.kind !== "bare" || g.is || (marked && a < g.from && PRICE.has(t[g.from - 1].k))) for (let i = a; i < b; i++) used.add(i);
  }

  const prices = found.filter((g) => g.kind === "price" || (g.kind === "bare" && used.has(g.from)));
  if (prices.every((g) => g.is === "old")) {
    // No "rupees" was said ("tomato 1 kilo 30"): the numbers at the very end are the prices. Only "30" is a price too, for the name already in its box.
    const last = found[found.length - 1];
    const end = [];
    if (last?.kind === "bare") {
      end.unshift(last);
      const prev = found[found.length - 2];
      if (prev?.kind === "bare" && prev.to === last.from && prev.value > last.value && !prev.words && !last.words) end.unshift(prev);
    }
    let stop = t.length;
    while (stop > 0 && (used.has(stop - 1) || LINK.has(t[stop - 1].k) || t[stop - 1].k === "only")) stop--; // ("20% off" may follow)
    if (end.length && last.to === stop && !used.has(last.from)) {
      for (let i = end[0].from; i < t.length; i++) used.add(i);
      prices.push(...end);
    }
  }

  const valued = prices.filter((g) => g.value > 0);
  const lastOf = (is) => valued.filter((g) => g.is === is).pop()?.value;
  let old = lastOf("old");
  let now = lastOf("new");
  const rest = valued.filter((g) => !g.is).map((g) => g.value);
  if (old == null && now == null && rest.length > 1) (old = Math.max(...rest)), (now = Math.min(...rest));
  else if (now == null && rest.length) now = rest[rest.length - 1];
  else if (old == null && rest.length && Math.max(...rest) > now) old = Math.max(...rest);
  const percent = found.filter((g) => g.kind === "percent" && g.value > 0).pop()?.value;
  const less = found.find((g) => g.kind === "less")?.value;
  if (less && old == null && now > less) (old = now), (now = old - less); // "40 rupees, 10 rupees off"
  else if (less && old > less && now == null) now = old - less;
  if (old != null && now == null && percent == null) (now = old), (old = undefined); // only the MRP was said: that is its price
  if (old === now) old = undefined;
  const say = (n) => (n == null ? "" : String(Math.round(n * 100) / 100));
  return { name: nameFrom(t.filter((x, i) => !used.has(i) && x.raw !== "₹>" && x.raw !== "₹<")), oldPrice: say(old), newPrice: say(now), percent: old != null && now != null ? "" : say(percent) };
}
