// Walking to a shop (Nearby Deals): the small rules behind the walk preview, the "Guide me" compass and the arrival count. Pure, so tests and the browser can use it.
import { distanceKm } from "./dealsCore.js";

export const ARRIVE_M = 50; // "arrived": within this many metres of the shop
export const ARRIVE_ACC_M = 40; // ...and the phone's own position error is no bigger than this (otherwise we can't tell)
export const GUIDE_ACC_M = 120; // the arrow is only shown when the phone knows where it is at least this well
export const LANDMARK_MAX = 80;

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const ok = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng);

/** Straight-line distance in metres. */
export const distanceM = (a, b) => (ok(a) && ok(b) ? distanceKm(a, b) * 1000 : null);

/** The compass direction (0-360, 0 = north, 90 = east) from one place to another, or null. */
export function bearingDeg(from, to) {
  if (!ok(from) || !ok(to)) return null;
  const f1 = rad(from.lat), f2 = rad(to.lat), dl = rad(to.lng - from.lng);
  const y = Math.sin(dl) * Math.cos(f2);
  const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

export const COMPASS_POINTS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];
/** The name of the nearest of the 8 compass points: "n", "ne", ... */
export const compassPoint = (bearing) => (Number.isFinite(bearing) ? COMPASS_POINTS[Math.round((((bearing % 360) + 360) % 360) / 45) % 8] : null);

/** How far to turn the arrow so it points at the shop: where the shop is, minus where the phone's top points (0-360). */
export const arrowAngle = (heading, bearing) => (Number.isFinite(heading) && Number.isFinite(bearing) ? (((bearing - heading) % 360) + 360) % 360 : null);

/** Is the customer at the shop? Close enough, and the phone sure enough about where it is. */
export const hasArrived = (metres, accuracy) => Number.isFinite(metres) && metres <= ARRIVE_M && Number.isFinite(accuracy) && accuracy <= ARRIVE_ACC_M;

/** Is the phone's position good enough to show an arrow at all? */
export const guideUsable = (accuracy) => Number.isFinite(accuracy) && accuracy <= GUIDE_ACC_M;

/** Check the line an owner typed ("Next to the blue temple gate"): up to 80 characters, one line. Empty = remove it. Returns { data } (string or null) or { error }. */
export function cleanLandmark(input) {
  if (input == null) return { data: null };
  if (typeof input !== "string") return { error: "Write a short line" };
  const text = input.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return { data: null };
  if (Array.from(text).length > LANDMARK_MAX) return { error: `Keep it to ${LANDMARK_MAX} characters` };
  return { data: text };
}

/** The phone's compass heading (0-360) from a device-orientation event: Safari gives it directly, others give alpha (anticlockwise from north when `absolute`). */
export function headingOf(e) {
  if (!e) return null;
  if (Number.isFinite(e.webkitCompassHeading)) return (e.webkitCompassHeading + 360) % 360;
  if (!((e.absolute || e.type === "deviceorientationabsolute") && Number.isFinite(e.alpha))) return null;
  // Held flat, the top edge points the way (360 - alpha). Held upright, as most people walk, the direction the BACK of the phone faces is the way.
  if (Number.isFinite(e.beta) && Number.isFinite(e.gamma) && Math.abs(e.beta) > UPRIGHT_BETA) {
    const a = rad(e.alpha), b = rad(e.beta), g = rad(e.gamma);
    const vx = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g);
    const vy = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g);
    return (deg(Math.atan2(vx, vy)) + 360) % 360;
  }
  return (360 - e.alpha + 360) % 360;
}

const UPRIGHT_BETA = 50; // more tilted than this (from flat) counts as held upright

/** The angle to draw so a turning arrow never spins the long way round: `next` (0-360) moved to the nearest equivalent of `prev` (any number). */
export const unwrapAngle = (prev, next) => (Number.isFinite(prev) ? prev + ((((next - prev) % 360) + 540) % 360) - 180 : next);

/** Google Maps walking directions. */
export const walkUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
