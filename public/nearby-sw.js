// Nearby Deals service worker (scope /nearby/ only). It makes the app installable and shows a
// friendly page when there is no internet. It never saves or serves old deals: prices must be fresh.
const OFFLINE_URL = "/offline.html";
const CACHE = "nb-shell-v2";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE_URL)));
  self.skipWaiting();
});

// Only this app's own old copies: the other apps on this address keep theirs.
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("nb-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.mode !== "navigate") return;
  event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
});

// Deal notifications the customer asked for (morning vegetables, meal times, "Remind me"). Tapping one opens that shop in the app.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Nearby Deals", {
      body: data.body || "",
      icon: data.icon || "/icon.png",
      badge: "/icon.png",
      tag: data.tag,
      image: data.image,
      actions: Array.isArray(data.actions) ? data.actions.slice(0, 2).filter((a) => a && typeof a.action === "string" && typeof a.title === "string") : undefined,
      data: { url: data.url || "/nearby", dir: data.dir || "" },
    })
  );
});

// The browser replaced this phone's subscription: subscribe again with the same settings. The app tells the server the new address the next time it opens.
self.addEventListener("pushsubscriptionchange", (event) => {
  const old = event.oldSubscription;
  if (!old || !old.options) return;
  event.waitUntil(self.registration.pushManager.subscribe(old.options).catch(() => {}));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // "Directions" opens the map walking to the shop; anything else (the notification itself, "View deal") opens the shop in the app.
  const dir = String(event.notification.data?.dir || "");
  if (event.action === "dir" && dir.startsWith("https://www.google.com/maps/")) return event.waitUntil(self.clients.openWindow(dir));
  const url = new URL(event.notification.data?.url || "/nearby", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) if (w.url.startsWith(self.location.origin + "/nearby") && "navigate" in w) return w.navigate(url).then((c) => c && c.focus());
      return self.clients.openWindow(url);
    })
  );
});
