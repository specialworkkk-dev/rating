// Counting what customers do (one count per person per day per kind) - shared by the shop page, the shop cards and the product sheet.

export function who() {
  try {
    let d = localStorage.getItem("nb_d");
    if (!d) {
      d = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem("nb_d", d);
    }
    return d;
  } catch {
    return null;
  }
}

const istDay = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

/**
 * True when this exact count was already sent from this phone today. The server counts a person once a day anyway, so sending it again only
 * costs a request and database work; this keeps the phone from asking twice. (Not for likes: those can be taken back and given again.)
 */
const unsend = (key) => {
  try {
    const s = JSON.parse(localStorage.getItem("nb_sent") || "null");
    if (s && Array.isArray(s.keys)) localStorage.setItem("nb_sent", JSON.stringify({ ...s, keys: s.keys.filter((k) => k !== key) }));
  } catch {}
};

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

/** kind: "open" | "directions" | "call". Never blocks or fails the tap. */
export function tap(slug, kind) {
  const key = `t:${kind}:${slug}`;
  if (sentToday(key)) return;
  // A count that never reached us (no signal) is tried again next time instead of being marked as sent for the day.
  fetch("/api/nearby/tap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, kind, d: who() }), keepalive: true })
    .then((res) => res.status >= 500 && unsend(key))
    .catch(() => unsend(key));
}

/** The app was opened today on this phone: one anonymous count per phone per day (so the admin sees how many customers there are). Never blocks or fails anything. */
export function visit() {
  const d = who();
  if (!d || sentToday("visit")) return;
  fetch("/api/nearby/visit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ d }), keepalive: true }).catch(() => {
    unsend("visit");
  });
}

/** kind: "like" | "unlike" | "share" | "click" on ONE product. Counted once per person (a like) or per person per day (click, share). Never blocks or fails the tap. */
export function react(dealId, kind) {
  if (typeof dealId !== "string") return;
  if ((kind === "click" || kind === "share") && sentToday(`r:${kind}:${dealId}`)) return;
  fetch("/api/nearby/react", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: dealId, kind, d: who() }), keepalive: true }).catch(() => {});
}

export const mapsUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
export const telHref = (phone) => (phone ? `tel:${String(phone).replace(/[^\d+]/g, "")}` : null);

/** Ask the product sheet (mounted once in the layout) to open. `shop` needs slug, name, area, lat, lng, phone. */
export const openProduct = (deal, shop) => window.dispatchEvent(new CustomEvent("nb-product", { detail: { deal, shop } }));

/** Show a small message at the bottom of the screen (see NbToast). */
export const toast = (text) => window.dispatchEvent(new CustomEvent("nb-toast", { detail: text }));

/** "smooth" unless the phone asked for less motion. */
export const scrollBehavior = () => (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
