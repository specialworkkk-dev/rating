import { queueEvent } from "@/components/nearbyBeacon";
import { isEco } from "@/components/nearbyEco";
import { sentToday } from "@/components/nearbyTap";

/** Count a view or a tap of a paid banner or a featured shop (once per person per day; the server decides). Never blocks or fails the tap. */
export function countAd(id, kind) {
  if (kind === "view" && isEco()) return; // economy mode: views are not counted (taps still are, and they are what an advertiser pays for)
  if (sentToday(`a:${kind}:${id}`)) return; // already sent today from this phone; the server counts once a day anyway
  queueEvent(["a", id, kind]);
}
