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

/** kind: "open" | "directions" | "call". Never blocks or fails the tap. */
export function tap(slug, kind) {
  fetch("/api/nearby/tap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, kind, d: who() }), keepalive: true }).catch(() => {});
}

/** kind: "like" | "unlike" | "share" | "click" on ONE product. Counted once per person (a like) or per person per day (click, share). Never blocks or fails the tap. */
export function react(dealId, kind) {
  if (typeof dealId !== "string") return;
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
