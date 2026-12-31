// What a backup contains. Shared by the download route and scripts/restore.mjs.
// Relative-import safe (no "@/").

/** Collections in every backup: shops, logins, feedback, figures, settings. */
export const ESSENTIAL = [
  "shops",
  "users",
  "feedbacks",
  "shoptotals",
  "shopdays",
  "shopmonths",
  "servicesettings",
  "appsettings",
  "tokenburns",
  // Offers (premium)
  "followers",
  "offers",
  "offerusages",
  "whatsappoptins",
  // Shop page (menu and info), Spin & Win prize codes, link taps, and the coin page
  "shoppages",
  "wheelspins",
  // Nearby Deals: the products on discount
  "deals",
  "dealsaccesses", // the "products only" password links (scrambled passwords)
  "dealvisitdays", // customers per day, once the one-per-phone records are gone
  "deallistings", // what each shop listed and at what price: the monthly bill is worked out from this
  "shoppayments", // what the shops on a fixed monthly price paid
  "linkstats",
  "coinposts",
  "coininterests",
];
/** Raw records (kept ~3 months), only in a full backup. */
export const RAW = ["ratings", "scans", "directtaps", "dealtaps"];

export const collectionsFor = (type) => (type === "full" ? [...ESSENTIAL, ...RAW] : ESSENTIAL);
