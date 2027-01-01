// The walking help in the Nearby Deals app (browser side): whether the admin switched the walk preview and "Something is wrong" on, and the phone's remembered place.

import { fresh, setEco } from "@/components/nearbyEco";
import { noteOpts, optsAt } from "@/components/nearbyOptsAt";
import { notOlder, optsParam } from "@/lib/nearbyOptsCore";

let cached = null; // { flags, at: when asked, o: the admin's latest change it knew of }
const KEY = "nb_flags"; // also kept on the phone, so the next visit within ten minutes (an hour in economy mode) asks nothing
const OFF = { walk: false, report: false };

function stored() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    return s && typeof s.at === "number" && s.flags ? s : null;
  } catch {
    return null;
  }
}

/** { walk, report }. Asked once (then kept ten minutes, or until the app hears that the admin changed a switch); any failure means "off", so nothing new ever shows by accident. */
export async function loadGuideFlags() {
  const known = cached || stored();
  if (known && Date.now() - known.at >= 0 && Date.now() - known.at < fresh("flags") && notOlder(known.o ?? 0, optsAt())) return known.flags;
  try {
    const res = await fetch(`/api/nearby/guide${optsParam(optsAt())}`);
    if (!res.ok) return OFF;
    const j = await res.json();
    if (typeof j.eco === "boolean") setEco(j.eco);
    cached = { flags: { walk: j.walk === true, report: j.report === true }, at: Date.now(), o: Number(j.at) || 0 };
    noteOpts(j.at);
    try {
      localStorage.setItem(KEY, JSON.stringify(cached));
    } catch {}
    return cached.flags;
  } catch {
    return OFF;
  }
}

/** One of the switches turned out to be different from what the phone remembers: ask again next time. */
export function forgetGuideFlags() {
  cached = null;
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

/** The place the app last found (to about 10 m, already kept on the phone for "shops near me"), or null. */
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
