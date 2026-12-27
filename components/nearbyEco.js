// Economy mode, phone side. The server says whether it is on (in the page, the shop list and the guide answers); the phone remembers it
// so even the first moments of the next visit already behave the same way. Never throws.
import { freshMs } from "@/lib/economyCore";

const KEY = "nb_eco";
let mem = false;

export function setEco(on) {
  mem = on === true;
  try {
    if (mem) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {}
}

export function isEco() {
  if (mem) return true;
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** How long the phone trusts what it knows ("page" | "back" | "flags"), in milliseconds, for the current mode. */
export const fresh = (what) => freshMs(what, isEco());
