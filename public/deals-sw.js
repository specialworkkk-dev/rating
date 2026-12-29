// Service worker for a shop's "products only" page (/deals/<shop>). It makes the page installable and shows a
// friendly page when there is no internet. It never saves old pages: products and prices must be fresh.
const OFFLINE_URL = "/offline.html";
const CACHE = "dl-shell-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE_URL)));
  self.skipWaiting();
});

// Only this app's own old copies: the other apps on this address keep theirs.
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("dl-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.mode !== "navigate") return;
  event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
});
