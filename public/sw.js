// Review Booster service worker for the owner/admin app (/app/...).
//
// A page is always asked for now, so it opens as the shop is now: its language, the add-ons the admin switched on, the current
// version of the app. Every page is also saved on the phone. Only when the internet takes longer than PATIENCE is the saved copy
// shown first; the page is then told to update itself (or to reload, after a new version or a logout) when the fresh one
// arrives. Without internet the saved copy (or a friendly offline page) is shown. Never the saved copy first on a slow line for the
// admin area and the owner pages where something is typed or edited (menu, products, messages): a form started from an old copy
// could save the old values back over the newer ones. Login, logout, a change of language and anything saved throw the saved copies away.
const CACHE = "rb-shell-v5";
const PAGES = "rb-pages-v2";
const OFFLINE_URL = "/offline.html";
const PATIENCE = 1200; // milliseconds
// Always loaded fresh (the saved copy only without internet): the admin area, and the owner's editing pages.
const FRESH_FIRST = ["/app/admin", "/app/dashboard/shop", "/app/dashboard/deals", "/app/dashboard/feedback"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([OFFLINE_URL])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("rb-") && k !== CACHE && k !== PAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Messages waiting for a page that hasn't started listening yet.
const pending = new Map();
function deliver(clientId, msg) {
  if (!clientId) return;
  pending.set(clientId, msg);
  self.clients.get(clientId).then((c) => c && c.postMessage(msg));
}

self.addEventListener("message", (event) => {
  const type = event.data && event.data.type;
  if (type === "rb-hello" && event.source) {
    const msg = pending.get(event.source.id);
    if (msg) {
      pending.delete(event.source.id);
      event.source.postMessage(msg);
    }
  } else if (type === "rb-clear") {
    event.waitUntil(caches.delete(PAGES));
  }
});

const pageKey = (url) => {
  const u = new URL(url);
  u.searchParams.delete("source"); // the installed app's start link
  return u.origin + u.pathname + u.search;
};
const buildOf = (html) => (html.match(/<meta name="rb-build" content="([^"]*)"/) || [])[1] || "";

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Something was saved (a form, a switch, a logout): the saved pages now show old values, so drop them before the app goes on.
  if (req.method !== "GET" && req.method !== "HEAD" && url.origin === self.location.origin && req.mode !== "navigate") {
    event.respondWith(
      fetch(req).then(async (res) => {
        if (res.ok) await caches.delete(PAGES);
        return res;
      })
    );
    return;
  }
  if (req.mode !== "navigate") return; // otherwise only page loads
  const appPage = url.pathname.startsWith("/app/") && !url.pathname.startsWith("/app/login");
  if (!appPage) {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  // These always load fresh: what an admin sees (and is allowed to see) must never be an old copy, and an editing page must
  // start from what is stored now. A saved copy is used only when there is no internet.
  if (FRESH_FIRST.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGES);
        const key = pageKey(req.url);
        try {
          const res = await fetch(req);
          const html = (res.headers.get("content-type") || "").includes("text/html");
          if (res.ok && !res.redirected && res.type === "basic" && html) await cache.put(key, res.clone());
          else if (res.redirected || res.status === 401 || res.status === 403) await cache.delete(key);
          return res;
        } catch {
          return (await cache.match(key)) || caches.match(OFFLINE_URL);
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(PAGES);
      const key = pageKey(req.url);
      const fresh = fetch(req).then((res) => {
        const html = (res.headers.get("content-type") || "").includes("text/html");
        if (res.ok && !res.redirected && res.type === "basic" && html) event.waitUntil(cache.put(key, res.clone()).catch(() => {}));
        else if (res.redirected || res.status === 401 || res.status === 403) event.waitUntil(cache.delete(key));
        return res;
      });
      const quick = await Promise.race([fresh.catch(() => null), new Promise((r) => setTimeout(r, PATIENCE, null))]);
      if (quick && quick.status < 500) return quick;
      const saved = await cache.match(key);
      if (!saved) return fresh.catch(() => caches.match(OFFLINE_URL));
      if (quick) return saved; // the server is in trouble: the saved copy, and no message to load the trouble

      // A slow line: show the saved copy now; update the page when the fresh one arrives.
      // (Keep a copy to compare: the browser reads the one we hand it.)
      const savedCopy = saved.clone();
      const clientId = event.resultingClientId;
      event.waitUntil(
        fresh
          .then(async (res) => {
            if (res.status >= 500) return;
            if (!res.ok || res.redirected) return deliver(clientId, { type: "rb-reload" }); // e.g. logged out
            const [a, b] = await Promise.all([savedCopy.text(), res.text()]);
            deliver(clientId, { type: buildOf(a) !== buildOf(b) ? "rb-reload" : "rb-refresh" });
          })
          .catch(() => {})
      );
      return saved;
    })()
  );
});
