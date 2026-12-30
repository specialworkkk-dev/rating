// Keeping the customer's own things on their phone.
import { SNAPSHOT_KEY } from "@/lib/nearbySnapshot";

/** Save `value` under `key`; true when it stayed. A full phone storage makes room first by letting the copy of the shop list go (it is fetched again). */
export function keep(key, value) {
  const text = JSON.stringify(value);
  try {
    localStorage.setItem(key, text);
    return true;
  } catch {}
  try {
    localStorage.removeItem(SNAPSHOT_KEY);
    localStorage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}
