// The admin's Errors page, pure rules (no database): what is worth keeping, what must never be kept, and which errors are the same one.

export const KEEP_ERROR_DAYS = 30; // an error not seen for this long deletes itself
export const MAX_MESSAGE = 300;
export const MAX_STACK = 1500;

/** Which part of the app it happened in, from the address or route. */
export const ERROR_APPS = {
  customer: { label: "Customer app", icon: "🛍️" },
  lari: { label: "Lari app", icon: "🛒" },
  owner: { label: "Shop owner app", icon: "🏪" },
  admin: { label: "Admin", icon: "🛠️" },
  rating: { label: "Rating pages", icon: "⭐" },
  job: { label: "Automatic jobs", icon: "⏰" },
  other: { label: "Other", icon: "•" },
};

const RULES = [
  [/^\/api\/cron(\/|$)/, "job"],
  [/^(\/api)?\/nearby(\/|$)/, "customer"],
  [/^\/deals(\/|$)|^\/api\/deals(-access)?(\/|$)/, "lari"],
  [/^\/app\/admin(\/|$)|^\/api\/admin(\/|$)/, "admin"],
  [/^\/app(\/|$)|^\/api\/(dashboard|account|auth)(\/|$)/, "owner"],
  [/^\/r(\/|$)|^\/api\/(rating|scan|feedback|google-direct|offers|shops)(\/|$)/, "rating"],
];
export function appOf(path) {
  const p = String(path || "").replace(/^\/app(?=\/(nearby|deals|r|api|app)(\/|$))/, ""); // (route files start with /app)
  return RULES.find(([re]) => re.test(p))?.[1] || "other";
}

/** Take out everything that could be about a person or a secret: what somebody typed, phone numbers, e-mail, addresses with a query, ids, keys. */
export function scrub(text, max = MAX_MESSAGE) {
  let s = String(text ?? "").slice(0, 8000);
  s = s.replace(/dup key: \{[\s\S]*?\}(?=\s|$)/g, "dup key: {…}");
  s = s.replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s/@]+@[^\s"')]+/gi, "[address]"); // an address with a login in it
  s = s.replace(/[^\s@"'<>(]+@[^\s@"'<>)]+\.[a-z]{2,}/gi, "[email]");
  s = s.replace(/\bBearer\s+\S+/gi, "Bearer [key]");
  s = s.replace(/(https?:\/\/[^\s"'?#)]+)[?#][^\s"')]*/gi, "$1");
  s = s.replace(/"([^"\n]*)"/g, (all, q) => (/^[A-Za-z0-9_.$/-]{0,40}$/.test(q) ? all : '"…"')); // quoted text can be what somebody typed; a plain name of a field stays
  s = s.replace(/'([^'\n]*)'/g, (all, q) => (/^[\x20-\x7e]*$/.test(q) ? all : "'…'"));
  s = s.replace(/\/(deals|nearby\/shop|r)\/[a-z0-9-]{2,60}(?=[/\s:)"']|$)/g, "/$1/[shop]");
  s = s.replace(/\b[a-f0-9]{24}\b/gi, "[id]");
  s = s.replace(/(?:\+|\b)\d(?:[\s().-]?\d){7,}\b/g, "[number]");
  s = s.replace(/\b(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{28,}\b/g, "[key]");
  return s.replace(/\r/g, "").trim().slice(0, max);
}

/** The page or route without its query and without ids or shop names: "/nearby/shop/[shop]". */
export function cleanPath(path) {
  const p = String(path || "").split(/[?#]/)[0].replace(/^https?:\/\/[^/]+/, "").slice(0, 300);
  return (
    scrub(p, 200)
      .replace(/^(\/api)?\/(deals|r)\/(?!\[)[^/]+/, "$1/$2/[shop]")
      .replace(/\/nearby\/shop\/(?!\[)[^/]+/, "/nearby/shop/[shop]") || "/"
  );
}

/** Two errors with the same key are the same error: numbers, ids and quoted parts don't tell them apart. */
export const errorKey = ({ kind, where, message }) => [kind, where, scrub(message).replace(/\d+/g, "#").replace(/"[^"]*"/g, '"…"').toLowerCase()].join("|");

// Not errors of the app: things a phone, an extension, a lost connection or a page closed too early causes. Also the way Next.js moves to another page.
const NOISE = [
  /^NEXT_(REDIRECT|NOT_FOUND|HTTP_ERROR)/,
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /AbortError|The (operation|user|request) (was )?aborted|aborted a request/i,
  /^(TypeError: )?(Failed to fetch|Load failed|NetworkError|network error|The network connection was lost|cancelled|The Internet connection appears to be offline)/i,
  /(chrome|moz|safari(-web)?)-extension:\/\//i,
  /Loading (CSS )?chunk .* failed|Failed to load chunk|dynamically imported module|ChunkLoadError/i, // a new version came out while the page was open
  /^(The )?(connection|client) (was )?(closed|disconnected)|ECONNRESET.*aborted|^aborted$/i,
  /play\(\) request was interrupted|NotAllowedError/i,
];
export function isNoise(message, stack = "") {
  const m = String(message || "").trim();
  return !m || NOISE.some((re) => re.test(m)) || /(chrome|moz|safari(-web)?)-extension:\/\//i.test(stack);
}

/** One error made ready to be kept: { kind, app, where, message, stack }, or null when it isn't one worth keeping. `kind`: server | phone | job. */
export function cleanError({ kind, app, where, message, stack }) {
  if (isNoise(message, stack)) return null;
  const at = String(where || "").startsWith("/") ? cleanPath(where) : scrub(where, 100) || "unknown";
  return { kind: ["server", "phone", "job"].includes(kind) ? kind : "server", app: app in ERROR_APPS ? app : appOf(where), where: at, message: scrub(message), stack: scrub(stack, MAX_STACK) };
}

/** A line our own code logs as "[part] what went wrong:", reason. Returns { tag, message, stack }, or null for any other line. */
export function fromLogLine(args) {
  const first = args[0];
  if (typeof first !== "string") return null;
  const m = /^\[([a-z][a-z0-9 -]{1,30})\]\s*/i.exec(first);
  if (!m) return null;
  const err = args.find((a) => a instanceof Error);
  const rest = args.slice(1).map((a) => (a instanceof Error ? a.message : typeof a === "string" ? a : "")).filter(Boolean);
  return { tag: m[1].toLowerCase(), message: [first.slice(m[0].length), ...rest].join(" ").trim(), stack: err?.stack || "" };
}

const TAG_APP = { nearby: "customer", beacon: "customer", ads: "customer", "nearby-push": "job", "nearby-remind": "job", cron: "job", cleanup: "job", queue: "job", images: "job", "token-burn": "job", "hold-discount": "job", milestone: "job", deals: "lari", boost: "lari", rating: "rating", scan: "rating", ticket: "rating", alert: "rating", totals: "rating", offers: "owner", upload: "admin", backup: "admin", services: "admin", poster: "admin" };
export const appOfTag = (tag) => TAG_APP[tag] || "other";

/** new | back (solved before, but it happened again) | solved */
export const errorStatus = (e) => (e.solvedAt ? "solved" : e.cameBack ? "back" : "new");
