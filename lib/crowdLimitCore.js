// How much one phone, and one network, may ask of the Nearby Deals app. Pure numbers and rules (no database), so tests can use them.
//
// In India an IPv4 address is often a whole mobile-data pool: hundreds of real customers behind one address. Limits written for one home
// would stop them. An IPv6 address (its first half, see lib/ipGroup.js) is one phone or one home. So each phone keeps the limit it always
// had, and only the total of a network that may be shared is larger. (A script can make up phone ids; the network's total still holds it.)
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Whether this network (as ipGroup gives it) may be shared by many customers: an IPv4 address in India (`country` as the host tells it, "" when it doesn't). */
export const isShared = (group, country = "") => (country === "" || country === "IN") && (/(^|:)\d{1,3}(\.\d{1,3}){3}$/.test(String(group || "")) || /^::ffff:/i.test(String(group || "")));

/**
 * one: a phone, or a network that is one home. many: all phones of a shared network together. `open`: asked without the phone's id (the shop
 * lists, notification pictures: the same ready answer for everyone), so on a shared network only the total counts.
 */
export const ASK = {
  search: { one: 40, many: 600, windowMs: MINUTE },
  area: { one: 60, many: 900, windowMs: MINUTE, open: true },
  global: { one: 90, many: 900, windowMs: MINUTE, open: true },
  beacon: { one: 300, many: 20_000, windowMs: HOUR },
  visit: { one: 30, many: 5_000, windowMs: HOUR },
  tap: { one: 120, many: 10_000, windowMs: HOUR },
  ad: { one: 240, many: 20_000, windowMs: HOUR },
  react: { one: 300, many: 20_000, windowMs: HOUR },
  note: { one: 300, many: 20_000, windowMs: HOUR },
  pushPlace: { one: 120, many: 10_000, windowMs: HOUR },
  pushImage: { one: 600, many: 6_000, windowMs: MINUTE, open: true },
};

/** The ones whose network total is kept in the database, because each one stores something: turning notifications on, "Remind me", and "Something is wrong". */
export const STORE = {
  pushOn: { one: 30, many: 600, windowMs: HOUR },
  remind: { one: 60, many: 1_200, windowMs: HOUR },
  report: { one: 12, many: 240, windowMs: HOUR },
};

/** How many counts one network may add in a day to one thing (a shop, a banner, a product), so made-up phone ids can't pump its numbers. */
export const DAY = {
  visit: { one: 720, many: 10_000 }, // customers who opened the app
  open: { one: 30, many: 300 }, // a shop opened, per shop
  go: { one: 30, many: 100 }, // directions or a call, per shop and kind, and directions per product (the app may say "N people asked for directions today")
  adView: { one: 40, many: 10_000 }, // per banner
  adClick: { one: 40, many: 400 },
  report: { one: 10, many: 60 }, // per shop, product and problem
  react: { one: 20, many: 200 }, // per product and kind
  note: { one: 600, many: 40_000 }, // the whole app's daily totals
};
export const DAY_MS = 24 * HOUR;

/** The first few of the day are only counted in this server's memory, so an ordinary customer costs no extra database write. */
export const freeOf = (limit) => Math.max(5, Math.floor(limit / 20));
