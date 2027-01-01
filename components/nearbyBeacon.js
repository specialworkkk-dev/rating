// The app's counts (opened today, shop taps, product clicks and shares, banner views and taps) travel together in ONE request instead of
// one each. They wait in a small queue kept on the phone (so nothing is lost if the page is closed), and leave when the page is hidden or
// closed, after a few seconds, or when enough have gathered. The server applies every count by the same once-a-day rules as before.
import { who } from "@/components/nearbyId";

const KEY = "nb_q";
const MAX_QUEUE = 40; // older counts are dropped beyond this (they are only counts)
const BATCH = 12; // send at once when this many are waiting
const SEND_MAX = 20; // the server takes up to 20 in one request
const WAIT_MS = 12_000; // otherwise send this long after the first one
const GIVE_UP = 3; // a batch the server keeps failing on is dropped after this many tries, so it can't block the ones behind it
let timer = null;
let sending = false;
let hooked = false;
let fails = 0;
let mem = []; // used when the browser won't keep anything (private mode, full storage)
let stuck = false; // the last change could not be kept: what is stored is out of date, `mem` is right

const same = (a, b) => a.join("|") === b.join("|");

function read() {
  if (stuck) return mem;
  try {
    const q = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (Array.isArray(q)) return q.filter((e) => Array.isArray(e));
  } catch {}
  return mem;
}
function write(q) {
  // Over the limit, the behaviour codes go first: a shop's counts matter more than a total.
  let over = q.length - MAX_QUEUE;
  const kept = over > 0 ? q.filter((e) => !(e[0] === "n" && over-- > 0)) : q;
  mem = kept.slice(-MAX_QUEUE);
  try {
    if (mem.length) localStorage.setItem(KEY, JSON.stringify(mem));
    else localStorage.removeItem(KEY);
    stuck = false;
  } catch {
    stuck = true;
  }
}
const later = (ms) => {
  if (!timer) timer = setTimeout(flushBeacon, ms);
};

/** Send what is waiting. Safe to call any time; one send at a time. A count that did not get through (no signal, server busy) stays queued. */
export function flushBeacon() {
  clearTimeout(timer);
  timer = null;
  if (sending || typeof fetch !== "function") return;
  const q = read();
  if (!q.length) return;
  const batch = q.slice(0, SEND_MAX);
  // A behaviour code is sent at most once: the server only adds it up, so sending it again would count this phone twice.
  if (batch.some((e) => e[0] === "n")) write(q.filter((e) => !(e[0] === "n" && batch.includes(e))));
  sending = true;
  fetch("/api/nearby/beacon", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ d: who(), e: batch }), keepalive: true })
    .then((res) => {
      // Sent, or refused for good (429 too many, 4xx): drop them. A server error (5xx) keeps them for next time, but only a few times.
      if (res.status >= 500 && ++fails < GIVE_UP) return;
      fails = 0;
      write(read().filter((e) => !batch.some((b) => same(b, e))));
      if (read().length) later(1000); // more were waiting behind this batch
    })
    .catch(() => {}) // no signal: keep them; the next hide, close or open sends them
    .finally(() => {
      sending = false;
    });
}

function hook() {
  if (hooked || typeof document === "undefined") return;
  hooked = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushBeacon();
  });
  window.addEventListener("pagehide", flushBeacon);
}

/** Add one count: ["v"], ["t", slug, kind], ["r", id, kind], ["a", id, kind] or ["n", code]. Never blocks or fails anything.
 *  `quiet`: don't start a send for it, let it travel with the next one (or when the page is hidden). */
export function queueEvent(e, { quiet = false } = {}) {
  try {
    hook();
    const q = read();
    if (!q.some((x) => same(x, e))) q.push(e);
    write(q);
    if (quiet) return;
    if (q.filter((x) => x[0] !== "n").length >= BATCH) flushBeacon();
    else later(WAIT_MS);
  } catch {}
}

/** Take a waiting count back (a newer one has made it out of date). */
export function unqueueEvent(e) {
  try {
    const q = read();
    const kept = q.filter((x) => !same(x, e));
    if (kept.length !== q.length) write(kept);
  } catch {}
}

/** At the start of a visit: send any counts left over from last time (the page was closed before they went), and listen for the page being hidden. */
export function initBeacon() {
  hook();
  if (read().length) later(3000);
}
