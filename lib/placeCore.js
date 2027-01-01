// "Where am I", as exactly as the phone can say: a quick reading first, then the GPS for some seconds, and the best reading wins.
// Plain functions, no imports, so tests can use them.

export const ROUGH_M = 100; // a reading less exact than this is called rough on the screens

const accOf = (r) => (Number.isFinite(r?.acc) ? r.acc : Infinity);

/** Is the reading `now` better than `best`? An exact older one loses its worth as the customer moves on ({ acc: metres, speed: m/s, at: ms }). */
export function betterReading(best, now) {
  if (!best) return true;
  const moved = Number.isFinite(now.speed) && now.speed > 0 ? (now.speed * Math.max(0, now.at - best.at)) / 1000 : 0;
  return accOf(now) <= accOf(best) + moved;
}

/**
 * A rough reading whose circle still holds the better known place says nothing new: the known one is kept. `meters`: how far apart they are.
 * (A place saved without its accuracy was rounded to about 100 m.)
 */
export const tellsNothing = (known, now, meters) => (known.acc ?? ROUGH_M) < accOf(now) && meters <= accOf(now);

/** What is kept on the phone: about 10 m exact, with how exact it was read. `held`: the newest reading was rougher, so its accuracy is not claimed. */
export const keptPlace = (r, at, seen) => ({ lat: Math.round(r.lat * 1e4) / 1e4, lng: Math.round(r.lng * 1e4) / 1e4, at, seen, ...(Number.isFinite(r.acc) ? { acc: Math.round(r.acc) } : {}), ...(r.held ? { held: true } : {}) });

/**
 * Find the place. `geo` is navigator.geolocation. A quick reading and the GPS are asked for together; `onFirst(r)` gets the first one if it is
 * not good yet, and `onDone(r)` the best one, as soon as it is within `goodM` metres or `waitMs` after the first. `onFail(code)` only when there
 * was no reading at all (1 = not allowed), also when the phone never answers (`giveUpMs`). Gives a function that stops it: nothing is called after that.
 * r = { lat, lng, acc (metres, or undefined), speed, at }
 */
export function findPlace(geo, { onFirst, onDone, onFail, goodM = 15, waitMs = 10_000, giveUpMs = 45_000, clock = Date.now } = {}) {
  let best = null;
  let over = false;
  let timer = 0;
  let watch = null;
  const failed = { quick: false, gps: false };
  const stop = () => {
    over = true;
    clearTimeout(timer);
    if (watch != null) geo.clearWatch(watch);
    watch = null;
  };
  const finish = () => {
    if (over) return;
    stop();
    onDone?.(best);
  };
  const got = (p) => {
    const c = p?.coords;
    if (over || !Number.isFinite(c?.latitude) || !Number.isFinite(c?.longitude)) return;
    const r = { lat: c.latitude, lng: c.longitude, acc: Number.isFinite(c.accuracy) ? c.accuracy : undefined, speed: c.speed, at: clock() };
    const first = !best;
    if (betterReading(best, r)) best = r;
    if (accOf(best) <= goodM || (failed.quick && failed.gps)) return finish();
    if (!first) return;
    clearTimeout(timer);
    timer = setTimeout(finish, waitMs);
    onFirst?.(r);
  };
  const lost = (which) => (e) => {
    if (over) return;
    failed[which] = true;
    if (e?.code !== 1 && !(failed.quick && failed.gps)) return;
    if (best) return finish();
    stop();
    onFail?.(e?.code);
  };
  // Some phones (an app on the iPhone's home screen, a question that was swiped away) never answer: then the button must come back.
  timer = setTimeout(() => {
    stop();
    onFail?.(3);
  }, giveUpMs);
  geo.getCurrentPosition(got, lost("quick"), { enableHighAccuracy: false, timeout: 12_000, maximumAge: 0 });
  if (over) return stop;
  watch = geo.watchPosition(got, lost("gps"), { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 });
  if (over) stop(); // answered at once
  return stop;
}
