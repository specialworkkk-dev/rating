// Pure rules for the admin's "By shop area" table (no database, so tests can use it). An area is what the owner typed for
// their shop, for example "Satellite, Ahmedabad". Different ways of typing the same place are put together: capital letters,
// spaces and dots do not matter, a missing city or comma is filled in when only one city fits, and a state, country, district,
// PIN code or landmark is left out. A place written in two scripts stays as two rows: nothing is translated.

const clean = (s) => String(s || "").normalize("NFC").replace(/\p{Cf}/gu, "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const keyOf = (s) => clean(s).replace(/ /g, "");
// "Gujarat", "India", "North Gujarat", "ગુજ." and so on
const STATES = "(?:(?:north|south|central|n|s|ઉત્તર|દક્ષિણ|उत्तर|दक्षिण)[\\s.]+)?(?:india|bharat|gujarat state|gujarat|gujrat|guj|gj|भारत|इंडिया|गुजरात|गुज|ભારત|ઇન્ડિયા|ઈન્ડિયા|ગુજરાત|ગુજ)";
const WIDER = new RegExp(`^(?:(?:${STATES})(?: |$))+$`, "u"); // a part that is only "Gujarat" or "Gujarat India"
const STATE_TAIL = new RegExp(`(?:[\\s\\-–—.(]+(?:${STATES}))+[\\s.)]*$`, "iu"); // "Ahmedabad Gujarat", "Ahmedabad (Gujarat)"
// Commas, or a dash with spaces round it. Not before a number ("Ahmedabad - 15"), nor after a label ("Dist - Anand").
const SPLIT = /[,،;|]|(?<!(?<![\p{L}\p{M}])(?:pin|code|no|dist|district|ta|tal|पिन|जि|ता|પિન|જિ|તા)\.?)\s[-–—]\s(?!\p{Nd})/iu;
// Taken out before anything else: PIN codes ("380015", "Pincode - 380 015", in any digits), phone numbers, "GJ-01", and
// the words "Area:" and "City -" used as labels.
const PIN = /[\s\-–—.(:]*(?:(?<![\p{L}\p{M}])(?:pin|पिन|પિન)(?:\s*(?:code|no|कोड|કોડ))*[\s\-–—.:]*)?(?<!\p{Nd})\p{Nd}{3}\s?\p{Nd}{3}(?!\p{Nd})\)?/giu;
const PHONE = /(?:(?<![\p{L}\p{M}])(?:mobile|mob|mo|phone|ph|m)\s*[.:\-–—]*\s*)?(?<!\p{Nd})\p{Nd}{5}\s?\p{Nd}{5}(?!\p{Nd})/giu;
const VEHICLE = /(?<![\p{L}\p{M}])gj\s*-\s*\p{Nd}{1,2}(?!\p{Nd})/giu;
const LABEL = /(^|[,;|]\s*)(?:area|city)\s*[:\-–—]\s*/giu;
const DIRECTION_DASH = /\s[-–—]\s(?=(?:east|west|north|south|ઇસ્ટ|વેસ્ટ|પૂર્વ|પશ્ચિમ|ईस्ट|वेस्ट|पूर्व|पश्चिम)(?![\p{L}\p{M}]))/giu; // "Maninagar - East"
// "Ahmedabad - 15" is a postal zone; "Sector - 21", "Sec-7" and "Part-2" are part of the name
const ZONE_TAIL = /(?<!(?:sector|sect|sec|phase|part|vibhag|block|ward|zone|road|plot|gidc|no|सेक्टर|सेक|से|विभाग|સેક્ટર|સેક|સે|વિભાગ)[\s.]*)\s*[-–—]\s*\p{Nd}{1,2}[\s.)]*$/iu;
// "District Anand", "Dist. Anand", "Anand Dist.", "Ta. Bardoli". The short forms need a dot or dash, so "Tal Chowk" keeps its name.
const DISTRICT = /^(?:(?:district|dist|जिला|જિલ્લો)(?![\p{L}\p{M}])[\s.:\-–—]*|(?:जि|જિ)\s*[.:\-–—]+\s*)/iu;
const DISTRICT_TAIL = /[\s.\-–—]+(?:district|dist|जिला|જિલ્લો)[\s.)]*$/iu;
const TALUKA = /^(?:(?:taluka|taluko|तालुका|તાલુકો)(?![\p{L}\p{M}])[\s.:\-–—]*|(?:tal|ta|ता|તા)\s*[.:\-–—]+\s*)/iu;
const TALUKA_TAIL = /[\s.\-–—]+(?:taluka|taluko|तालुका|તાલુકો)[\s.)]*$/iu;
const AT_POST = /^(?:at(?![\p{L}\p{M}])\s*(?:(?:&|and|\+)\s*)?(?:(?:post|po)(?![\p{L}\p{M}]))?|(?:મુ|मु)(?![\p{L}\p{M}])\.?\s*(?:(?:પો|पो)(?![\p{L}\p{M}]))?)[\s.:\-–—]*/iu; // "At & Po. Kadod"
// a landmark, floor or shop number is not an area: "Near HDFC Bank", "B/h school", "Shop No. A-4", "First floor", "બેંક પાસે"
const LANDMARK = /^(?:(?:near|nearby|nr|opp|opposite|behind|beside|b h|next to)(?= )|(?:shop|flat|office|stall|unit|dukan|દુકાન|શોપ|दुकान|शॉप)(?: (?:no|નં|नं))? (?:\p{L}{1,2} )?\p{Nd}|(?:ff|gf|sf) \p{Nd}|(?:ground|first|second|third|\p{Nd}+(?:st|nd|rd|th)) floor)|(?<= )(?:pase|paase|ni same|ni bajuma|પાસે|સામે|પાછળ|નજીક|બાજુમાં|के पास|के सामने|के पीछे|के बाजू में)$/u;
const isLandmark = (p) => LANDMARK.test(clean(p));

/** "Near the lake, Satellite, Ahmedabad, Gujarat 380015" → { place: "Satellite", city: "Ahmedabad" }. */
function parts(text) {
  let list = String(text || "")
    .replace(PIN, " ") // first, so a dash inside "Pin - 380015" cannot part the label from its number
    .replace(PHONE, " ")
    .replace(VEHICLE, " ")
    .replace(LABEL, "$1")
    .replace(DIRECTION_DASH, " ")
    .split(SPLIT)
    .map((p) => p.replace(/\s+/g, " ").trim().replace(AT_POST, ""))
    .filter((p) => keyOf(p));
  while (list.length > 1 && WIDER.test(clean(list.at(-1).replace(ZONE_TAIL, "")))) list.pop(); // also "Gujarat - 15"
  if (list.length > 2 && (DISTRICT.test(list.at(-1)) || DISTRICT_TAIL.test(list.at(-1)))) list.pop(); // the district says nothing more when a town is already there
  list = list.map((p, i) => p.replace(TALUKA, "").replace(TALUKA_TAIL, "").replace(i ? /^(?:ta|ता|તા)\s+/iu : TALUKA, "").trim() || p); // "Kadod, Ta Bardoli"
  if (list.length) list[list.length - 1] = list.at(-1).replace(DISTRICT_TAIL, "").trim() || list.at(-1);
  if (list.length > 1) list[list.length - 1] = list.at(-1).replace(DISTRICT, "").trim() || list.at(-1);
  if (list.length) {
    const last = list.at(-1);
    const short = last.replace(STATE_TAIL, "");
    list[list.length - 1] = short.replace(ZONE_TAIL, "").trim() || last;
  }
  list = list.filter((p, i) => i === 0 || keyOf(p) !== keyOf(list[i - 1])); // "Anand, Dist. Anand"
  const named = list.filter((p) => !isLandmark(p));
  if (named.length) list = named;
  if (list.length > 1) return { place: list.at(-2), city: list.at(-1) };
  return { place: list[0] || "", city: "" };
}

/** The spelling used most often; on a tie, one with a capital letter. */
export function common(spellings) {
  const n = new Map();
  for (const s of spellings) n.set(s, (n.get(s) || 0) + 1);
  const capital = (s) => Number(s !== s.toLowerCase());
  return [...n].sort((a, b) => b[1] - a[1] || capital(b[0]) - capital(a[0]) || a[0].localeCompare(b[0]))[0]?.[0] || "";
}

/** Each shop's { place, city }, with a city written without its comma, or left out, filled in where only one fits. */
export function places(texts) {
  const list = texts.map(parts);
  const plain = new Set(list.map((p) => keyOf(p.city)));
  for (const p of list) {
    const base = p.city.replace(/\s+(?:city|શહેર|शहर)$/iu, ""); // "Surat City" beside "Surat"; "Wadhwan City" alone stays
    if (plain.has(keyOf(base))) p.city = base;
  }
  const cities = new Map(list.filter((p) => p.city).map((p) => [keyOf(p.city), p.city]));
  const written = new Set(list.filter((p) => p.city).map((p) => `${keyOf(p.place)}|${keyOf(p.city)}`));
  const join = (p, head, tail) => {
    if (!written.has(`${keyOf(head)}|${keyOf(tail)}`)) return false;
    p.place = head;
    p.city = tail;
    return true;
  };
  for (const p of list) {
    if (p.city) continue;
    const marked = p.place.match(/^(.*[^\s\-–—./:(])\s*[\-–—./:(]+\s*([^\-–—./:(]+?)[\s.)]*$/u); // "Satellite-Ahmedabad"
    if (marked && join(p, marked[1], marked[2])) continue;
    const words = p.place.split(" ");
    // "Satellite Ahmedabad", when another shop wrote "Satellite, Ahmedabad". Nothing less: "New Ranip" is one name.
    for (let n = 2; n >= 1; n--) {
      const tail = words.slice(-n).join(" ");
      if (words.length > n && join(p, words.slice(0, -n).join(" "), tail)) break;
    }
  }
  const citiesOf = new Map();
  for (const p of list) {
    if (!p.city) continue;
    const k = keyOf(p.place);
    if (!citiesOf.has(k)) citiesOf.set(k, new Set());
    citiesOf.get(k).add(keyOf(p.city));
  }
  for (const p of list) {
    const known = citiesOf.get(keyOf(p.place));
    if (!p.city && known?.size === 1) p.city = cities.get([...known][0]);
  }
  return list;
}

/**
 * One row per area from one entry per shop: { area (as typed), listed (in the app now), opens, directions, calls,
 * cats: { category: products opened } }. A shop that is not listed and had nothing is left out. Most directions and calls
 * come first.
 * → [{ key, label, shops, opens, directions, calls, top (the category opened most, or null) }]
 */
export function areaRows(shops) {
  const used = shops.filter((s) => s.listed || s.opens || s.directions || s.calls);
  const where = places(used.map((s) => s.area));
  const rows = new Map();
  used.forEach((s, i) => {
    const { place, city } = where[i];
    const key = `${keyOf(place)}|${keyOf(city)}`;
    if (!rows.has(key)) rows.set(key, { key, places: [], cities: [], shops: 0, opens: 0, directions: 0, calls: 0, cats: new Map() });
    const row = rows.get(key);
    if (place) row.places.push(place);
    if (city) row.cities.push(city);
    if (s.listed) row.shops++;
    row.opens += s.opens || 0;
    row.directions += s.directions || 0;
    row.calls += s.calls || 0;
    for (const [c, n] of Object.entries(s.cats || {})) row.cats.set(c, (row.cats.get(c) || 0) + n);
  });
  return [...rows.values()]
    .map(({ places: p, cities: c, cats, ...row }) => ({
      ...row,
      label: [common(p), common(c)].filter(Boolean).join(", ") || "No area written",
      top: [...cats].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || null,
    }))
    .sort((a, b) => b.directions + b.calls - (a.directions + a.calls) || b.opens - a.opens || b.shops - a.shops || a.label.localeCompare(b.label));
}
