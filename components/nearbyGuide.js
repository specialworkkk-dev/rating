// The walking help in the Nearby Deals app (browser side): which parts the admin switched on, and the phone's remembered place.

let cached = null; // { flags, at }
const FRESH_MS = 60_000; // an admin switch-off reaches an open app within about a minute (plus the network cache)
const OFF = { walk: false, compass: false };

/** { walk, compass }. Asked once (then kept ten minutes); any failure means "off", so nothing new ever shows by accident. */
export async function loadGuideFlags() {
  if (cached && Date.now() - cached.at < FRESH_MS) return cached.flags;
  try {
    const res = await fetch("/api/nearby/guide");
    if (!res.ok) return OFF;
    const j = await res.json();
    cached = { flags: { walk: j.walk === true, compass: j.compass === true }, at: Date.now() };
    return cached.flags;
  } catch {
    return OFF;
  }
}

/** The place the app last found (rounded to about 100 m, already kept on the phone for "shops near me"), or null. */
export function savedLocation() {
  try {
    const s = JSON.parse(localStorage.getItem("nb_loc") || "null");
    return Number.isFinite(s?.lat) && Number.isFinite(s?.lng) ? { lat: s.lat, lng: s.lng } : null;
  } catch {
    return null;
  }
}

const SKIP_KEY = "nb_skipwalk";
export const walkSkipped = () => {
  try {
    return localStorage.getItem(SKIP_KEY) === "1";
  } catch {
    return false;
  }
};
export const setWalkSkipped = (on) => {
  try {
    if (on) localStorage.setItem(SKIP_KEY, "1");
    else localStorage.removeItem(SKIP_KEY);
  } catch {}
};
