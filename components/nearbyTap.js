// Counting what customers do (one count per person per day per kind) - shared by the shop page, the shop cards and the product sheet.
// The counts are queued and sent together in one request (see nearbyBeacon.js); likes and un-likes are sent at once.
import { queueEvent, unqueueEvent } from "@/components/nearbyBeacon";
import { who } from "@/components/nearbyId";
import { note, teach } from "@/components/nearbyTaste";

export { who };

const istDay = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

/**
 * True when this exact count was already sent from this phone today. The server counts a person once a day anyway, so sending it again only
 * costs a request and database work; this keeps the phone from asking twice. (Not for likes: those can be taken back and given again.)
 */
export function sentToday(key) {
  try {
    const day = istDay();
    const s = JSON.parse(localStorage.getItem("nb_sent") || "null");
    const keys = s?.day === day && Array.isArray(s.keys) ? s.keys : [];
    if (keys.includes(key)) return true;
    localStorage.setItem("nb_sent", JSON.stringify({ day, keys: [...keys, key].slice(-300) }));
  } catch {}
  return false;
}

/** kind: "open" | "directions" | "call". `shop` (optional): { ad } for a paid card, { from } where the product was
 *  opened. `deal` (optional): the product they asked for directions from: it is counted for that product too (the admin's Trending page). Never blocks or fails the tap. */
export function tap(slug, kind, shop = null, deal = null) {
  if (kind === "directions" && deal) react(deal.id, "directions");
  if (kind !== "open") {
    if (!shop?.ad) teach("go", { slug }); // a paid card teaches the feed nothing
    note(shop?.from === "feed" ? "go_feed" : "go_else");
  }
  const key = `t:${kind}:${slug}`;
  if (sentToday(key)) return;
  queueEvent(["t", slug, kind]); // a count that doesn't get through stays in the queue and goes next time
}

/** The app was opened today on this phone: one anonymous count per phone per day (so the admin sees how many customers there are). Never blocks or fails anything. */
export function visit() {
  const d = who();
  if (!d || sentToday("visit")) return;
  queueEvent(["v"]);
}

/** kind: "like" | "unlike" | "share" | "click" | "directions" on ONE product. Counted once per person (a like) or per person per day (the others). Never blocks or fails the tap. */
export function react(dealId, kind) {
  if (typeof dealId !== "string") return;
  if (kind !== "like" && kind !== "unlike") {
    if (sentToday(`r:${kind}:${dealId}`)) return;
    queueEvent(["r", dealId, kind]);
    return;
  }
  unqueueEvent(["r", dealId, kind === "like" ? "unlike" : "like"]); // an older one still waiting is out of date now
  fetch("/api/nearby/react", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: dealId, kind, d: who() }), keepalive: true })
    .then((res) => res.status >= 500 && queueEvent(["r", dealId, kind]))
    .catch(() => queueEvent(["r", dealId, kind])); // no internet or the server had a hiccup: it travels with the next batch
}

export const mapsUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
export const telHref = (phone) => (phone ? `tel:${String(phone).replace(/[^\d+]/g, "")}` : null);

/** Ask the product sheet (mounted once in the layout) to open. `shop` needs slug, name, area, lat, lng, phone. */
export const openProduct = (deal, shop, from = "") => window.dispatchEvent(new CustomEvent("nb-product", { detail: { deal, shop: from ? { ...shop, from } : shop } }));

/** Show a small message at the bottom of the screen (see NbToast). */
export const toast = (text) => window.dispatchEvent(new CustomEvent("nb-toast", { detail: text }));

/** "smooth" unless the phone asked for less motion. */
export const scrollBehavior = () => (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
