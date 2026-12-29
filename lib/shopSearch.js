// The admin's shop search boxes, database side. The database looks through every shop itself and only sends back the few that are shown.
import { connectDB } from "@/lib/db";
import { cleanWord, SCREENS } from "@/lib/shopSearchCore";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

const inApp = { dealsLimit: { $gt: 0 } };
const placed = { "dealsLocation.lat": { $type: "number" }, "dealsLocation.lng": { $type: "number" } };

/** In the app, or with a products link although no products are allowed any more. */
async function withLink() {
  const rest = await Shop.find({ dealsLimit: { $not: { $gt: 0 } } }).select("_id").lean();
  const linked = rest.length ? await DealsAccess.find({ _id: { $in: rest.map((s) => s._id) } }).select("_id").lean() : [];
  return linked.length ? { $or: [inApp, { _id: { $in: linked.map((a) => a._id) } }] } : inApp;
}

// Which shops a screen can choose from, in what order, and what it gets to know about each.
const loc = (s) => (Number.isFinite(s.dealsLocation?.lat) ? { lat: s.dealsLocation.lat, lng: s.dealsLocation.lng, area: s.dealsLocation.area || "", address: s.dealsLocation.address || "" } : null);
const HOW = {
  share: { from: () => ({ ...inApp, ...placed }), sort: { name: 1 }, fields: ["slug", "brandNearbyPoster"], row: (s) => ({ slug: s.slug, brand: Boolean(s.brandNearbyPoster) }) },
  ads: { from: () => ({ ...inApp, ...placed }), sort: { name: 1 }, fields: ["dealsLocation.lat", "dealsLocation.lng"], row: (s) => ({ lat: s.dealsLocation.lat, lng: s.dealsLocation.lng }) },
  building: { from: withLink, sort: { area: 1, name: 1 }, fields: ["dealsLocation.lat", "dealsLocation.lng", "dealsLocation.address"], row: (s) => ({ loc: loc(s) }) },
  pin: { from: async () => ({ $and: [await withLink(), placed] }), sort: { area: 1, name: 1 }, fields: ["dealsLocation.lat", "dealsLocation.lng", "dealsLocation.address"], row: (s) => ({ loc: loc(s) }) },
  boost: {
    from: () => ({ $or: [inApp, { boostOn: true }] }),
    sort: { on: -1, name: 1 },
    fields: ["slug", "boostOn", "boostDiscountPct", "boostFree"],
    row: (s) => ({ slug: s.slug, boostOn: Boolean(s.boostOn), discountPct: s.boostDiscountPct || 0, free: s.boostFree || 0 }),
  },
};

const escapeRx = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** { rows, total }: the first shops for a screen ("share", "ads", "building", "pin", "boost") that fit the typed text, and how many fit in all. */
export async function searchShops(screen, q = "") {
  const how = HOW[screen];
  const { rows: most, text } = SCREENS[screen];
  await connectDB();
  const word = cleanWord(q);
  const field = { name: "$name", slug: "$slug", area: "$dealsLocation.area" };
  const joined = { $concat: text.flatMap((k, i) => [...(i ? [" "] : []), { $ifNull: [field[k], ""] }]) };
  const fits = word ? [{ $match: { $expr: { $regexMatch: { input: joined, regex: escapeRx(word), options: "i" } } } }] : [];
  const [found] = await Shop.aggregate(
    [
      { $match: await how.from() },
      ...fits,
      { $project: { name: 1, "dealsLocation.area": 1, ...Object.fromEntries(how.fields.map((f) => [f, 1])), area: { $ifNull: ["$dealsLocation.area", ""] }, on: { $eq: ["$boostOn", true] } } },
      { $facet: { rows: [{ $sort: { ...how.sort, _id: 1 } }, { $limit: most }], n: [{ $count: "all" }] } },
    ],
    { collation: { locale: "en" } } // "apna Chai" stands before "Zed Stores"
  );
  return { rows: found.rows.map((s) => ({ id: String(s._id), name: s.name, area: s.area, ...how.row(s) })), total: found.n[0]?.all || 0 };
}

export const boostOnCount = async () => {
  await connectDB();
  return Shop.countDocuments({ boostOn: true });
};
