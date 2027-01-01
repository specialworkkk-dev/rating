// "Something is wrong" in the customer app: what a customer can say, and how it is kept. Pure (no database), so tests and the browser can use it.

/** What can be wrong, in the order it is offered. `deal`: it is about one product, so it can only be said on a product; the others are about the shop. */
export const REPORT_KINDS = {
  price: { deal: true, word: "rpPrice", label: "Wrong price", icon: "🏷️" },
  place: { deal: false, word: "rpPlace", label: "Wrong place", icon: "📍" },
  closed: { deal: false, word: "rpClosed", label: "Shop closed", icon: "🔒" },
  gone: { deal: true, word: "rpGone", label: "Product not there", icon: "📦" },
};
export const KEEP_REPORT_DAYS = 60;

/** The choices on a product, or on a shop's own page. */
export const reportChoices = (onProduct) => Object.entries(REPORT_KINDS).filter(([, k]) => onProduct || !k.deal).map(([id]) => id);

const SLUG_RE = /^[a-z0-9-]{1,60}$/;
const DEAL_RE = /^[a-f0-9]{24}$/;

/** What the phone sent → { slug, kind, deal (null when it is about the shop) }, or null when it makes no sense. */
export function cleanReport(body) {
  const slug = typeof body?.slug === "string" ? body.slug.toLowerCase() : "";
  const kind = typeof body?.kind === "string" && Object.hasOwn(REPORT_KINDS, body.kind) ? body.kind : "";
  if (!SLUG_RE.test(slug) || !kind) return null;
  if (!REPORT_KINDS[kind].deal) return { slug, kind, deal: null };
  return typeof body.deal === "string" && DEAL_RE.test(body.deal) ? { slug, kind, deal: body.deal } : null;
}

/** One row per shop, product and problem: ten customers who say the same thing are one row with the number ten. */
export const reportId = (shopId, dealId, kind) => `${shopId}:${dealId || "-"}:${kind}`;
export const REPORT_ID_RE = /^[a-f0-9]{24}:([a-f0-9]{24}|-):(price|place|closed|gone)$/;

/** Is a report marked as solved? One that customers sent again after that is open again. */
export const reportStatus = (r) => (r.solvedAt ? "solved" : r.again ? "again" : "new");
