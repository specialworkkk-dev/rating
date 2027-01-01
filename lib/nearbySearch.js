// The customers' search, as app/api/nearby/route.js asks for it.
//
// Few people searching: the database is asked each time (getNearbySearch), so every answer is as fresh as can be and nothing extra is read.
// Many people searching: this server reads every shop and product once, keeps them in its memory and answers from there, without the database. It
// reads them again after REFRESH_MS while people go on searching, and never answers with anything older than MAX_AGE_MS. If anything about that
// goes wrong, or there are too many products to keep, the database is asked as before.
import { after } from "next/server";
import { connectDB } from "@/lib/db";
import { dealsForSearch, foldCat, viewNow, getNearbySearch, LIVE_DEALS, proofOf, publicCard, shopsForSearch, toCards } from "@/lib/deals";
import { SEARCH_SIZE } from "@/lib/dealsArea";
import { DEAL_CATEGORY_IDS, istToday } from "@/lib/dealsCore";
import { searchIndex, searchRows } from "@/lib/searchCore";
import { fixQuery, vocabulary } from "@/lib/searchFix";
import Deal from "@/models/Deal";
import Shop from "@/models/Shop";

const BUSY = { searches: 8, most: 60, perProducts: 2000, ms: 20_000 }; // this many searches in this time on this server: worth keeping the list in memory (one more for every so many products: a long list costs more to read)
const REFRESH_MS = 35_000;
const MAX_AGE_MS = 60_000;
const WAIT_MS = 4000; // while the list is being read, a search waits this long for it before it asks the database itself
const MAX_PRODUCTS = 150_000; // more than this is too much to keep and read again every minute
const REST_MS = 60_000; // after a failure, or when there is too much: how long until it is tried again
const TEXT_MS = 10_000; // an answer that is ready is given to everyone who asks the same for this long
const TEXT_MAX = 20_000_000; // characters, all answers together
const PROOF_WAIT_MS = 500; // the lines about today are an extra: a search waits no longer than this for them
const WORDS_MS = 300_000; // how long the words for typing mistakes are kept

const allowed = () => process.env.NEARBY_SEARCH_MEMORY !== "off";

let list = null; // { index, at, ends, view }
let loading = null;
let restUntil = 0;
let recent = []; // when the last searches came
let size = 0; // how many products there were when the list was last read

const breathe = () => new Promise((r) => setImmediate(r)); // let waiting requests through in between

async function load() {
  const at = Date.now();
  await connectDB();
  if ((await Deal.countDocuments(LIVE_DEALS()).limit(MAX_PRODUCTS + 1)) > MAX_PRODUCTS) throw new Error("more products than this server keeps in memory");
  const [view, shops, deals] = await Promise.all([viewNow(), shopsForSearch(), dealsForSearch()]);
  const byShop = new Map();
  for (const d of deals) {
    const k = String(d.shopId);
    (byShop.get(k) || byShop.set(k, []).get(k)).push(d);
  }
  size = deals.length;
  const index = searchIndex();
  let ends = Infinity; // the first moment something here ends: from then on the list is out of date
  for (let i = 0; i < shops.length; i += 250) {
    const some = shops.slice(i, i + 250);
    for (const card of toCards(some, some.flatMap((s) => byShop.get(String(s._id)) || []), view)) {
      index.add(card);
      if (card.liveUntil) ends = Math.min(ends, Date.parse(card.liveUntil));
      for (const d of card.deals) ends = Math.min(ends, Date.parse(d.endsAt));
    }
    await breathe();
  }
  list = { index: index.done(), at, ends, view };
  texts.clear();
  textSize = 0;
}

/** Reads the list again, once at a time. Never throws: true when there is a new one. */
function reload() {
  loading ??= load()
    .then(() => true)
    .catch((err) => {
      restUntil = Date.now() + REST_MS;
      console.error("[search] the list could not be kept in memory, the database is asked instead:", err?.message);
      return false;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

const good = (view) => {
  const now = Date.now();
  return list && list.view === view && now - list.at < MAX_AGE_MS && now <= list.ends ? list : null;
};

/** The list in memory when it may be used now, else null (then the database is asked). */
async function fromMemory() {
  if (!allowed()) return null;
  const now = Date.now();
  recent.push(now);
  const need = Math.min(BUSY.most, Math.max(BUSY.searches, Math.ceil(size / BUSY.perProducts)));
  if (recent.length > BUSY.most) recent = recent.slice(-BUSY.most);
  const busy = recent.length >= need && now - recent[recent.length - need] < BUSY.ms;
  const view = await viewNow();
  const have = good(view);
  if (busy && now > restUntil && (!have || now - have.at > REFRESH_MS)) {
    const work = reload();
    after(() => work); // (the server stays awake until it is done)
  }
  if (have || !loading) return have;
  await Promise.race([loading, new Promise((r) => setTimeout(r, WAIT_MS))]);
  return good(view);
}

// Today's directions and calls of a shop ("14 people asked for directions"), kept for a minute so that a search does not ask for them again.
let proofs = { day: "", by: new Map() };
async function withProof(cards) {
  const day = istToday();
  if (proofs.day !== day || proofs.by.size > 50_000) proofs = { day, by: new Map() };
  const { by } = proofs;
  const now = Date.now();
  const ask = cards.filter((c) => !(by.get(String(c._id))?.exp > now));
  if (ask.length) {
    const work = proofOf(ask.map((c) => c._id)).then((got) => {
      for (const c of ask) by.set(String(c._id), { exp: now + MAX_AGE_MS, v: got.get(String(c._id)) || null });
    });
    await Promise.race([work, new Promise((r) => setTimeout(r, PROOF_WAIT_MS))]);
  }
  return cards.map((c) => publicCard({ ...c, ...by.get(String(c._id))?.v }));
}

let words = null; // { exp, v: a promise }
/** The words of the products and shops in the app, for typing mistakes. */
function vocabularyNow(mem) {
  if (words && words.exp > Date.now()) return words.v;
  const read = async () => {
    if (mem) return vocabulary(mem.index.rows.map((r) => [r.own, ...r.names].join("\n")));
    const [names, shops] = await Promise.all([
      Deal.aggregate([{ $match: LIVE_DEALS() }, { $group: { _id: "$name" } }, { $limit: 60_000 }]),
      Shop.find({ dealsLimit: { $gt: 0 } }).select("name dealsLocation.area dealsLocation.address").limit(60_000).lean(),
    ]);
    return vocabulary([...names.map((x) => x._id), ...shops.flatMap((s) => [s.name, s.dealsLocation?.area || "", s.dealsLocation?.address || ""])]);
  };
  const mine = { exp: Date.now() + WORDS_MS, v: read() };
  mine.v.catch(() => words === mine && (words = null));
  words = mine;
  return mine.v;
}

/** { shops, fixed }: `fixed` is what was searched for instead, when the words as typed find nothing and look like a typing mistake. */
async function find(ask, mem) {
  const one = async (q) => {
    if (!mem) return getNearbySearch({ ...ask, q });
    const category = DEAL_CATEGORY_IDS.includes(ask.category) ? foldCat(ask.category, mem.view.fold) : "";
    return withProof(searchRows(mem.index, { ...ask, category, q, n: SEARCH_SIZE }));
  };
  const shops = await one(ask.q);
  if (shops.length || !ask.q) return { shops };
  try {
    for (const q of fixQuery(ask.q, await vocabularyNow(mem))) {
      const other = await one(q);
      if (other.length) return { shops: other, fixed: q };
    }
  } catch (err) {
    console.error("[search] the typing mistake could not be looked at:", err?.message); // a bonus: nothing found is still a right answer
  }
  return { shops };
}

const texts = new Map(); // what was asked -> { exp, body: a promise of { text, count } }
let textSize = 0;

/**
 * The answer to a search as text: { text, count }. `ask`: { q, category, under, cell }. `wrap({ shops, fixed })`: the whole answer as an object (may
 * be a promise); `tag`: what else it depends on. While the list is in memory, everyone who asks the same gets the same text for some seconds.
 */
export async function searchAnswer(ask, wrap, tag = "") {
  const build = async (mem) => {
    const r = await find(ask, mem);
    return { text: JSON.stringify(await wrap(r)), count: r.shops.length };
  };
  let mem = null;
  try {
    mem = await fromMemory();
    if (!mem) return await build(null);
    const key = `${ask.q.trim().toLowerCase()}|${ask.category}|${ask.under ?? ""}|${ask.cell ? `${ask.cell.cx}_${ask.cell.cy}` : ""}|${tag}`;
    const kept = texts.get(key);
    if (kept && kept.exp > Date.now()) return await kept.body;
    const body = build(mem);
    const mine = { exp: Date.now() + TEXT_MS, body };
    texts.set(key, mine);
    const done = await body.catch((err) => {
      if (texts.get(key) === mine) texts.delete(key);
      throw err;
    });
    textSize += done.text.length;
    if (textSize > TEXT_MAX) {
      texts.clear();
      textSize = 0;
    }
    return done;
  } catch (err) {
    if (!mem) throw err;
    console.error("[search] could not be answered from memory, the database is asked:", err?.message);
    return build(null);
  }
}
