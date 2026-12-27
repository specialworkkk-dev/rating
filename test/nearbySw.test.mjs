import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

// Runs the real service worker file against a tiny fake of the browser, to check what it shows and where a tap goes.
function boot() {
  const listeners = {};
  const shown = [];
  const opened = [];
  const self = {
    location: { origin: "https://app.test" },
    registration: { showNotification: (title, opts) => (shown.push({ title, opts }), Promise.resolve()), pushManager: { subscribe: () => Promise.resolve() } },
    clients: { matchAll: () => Promise.resolve([]), openWindow: (u) => (opened.push(u), Promise.resolve()), claim: () => Promise.resolve() },
    addEventListener: (t, fn) => (listeners[t] = fn),
    skipWaiting() {},
  };
  vm.runInNewContext(fs.readFileSync(new URL("../public/nearby-sw.js", import.meta.url), "utf8"), { self, caches: { open: () => Promise.resolve({ add() {} }), keys: () => Promise.resolve([]), match() {} }, fetch() {}, URL, Promise, JSON, Array, String });
  return { listeners, shown, opened };
}

test("a deal notification shows the big picture, the two buttons and keeps the shop and map addresses", async () => {
  const b = boot();
  const pending = [];
  const data = { title: "🥬 20% off · Tomato", body: "x", image: "/api/nearby/pushimg/a?v=1", url: "/nearby/shop/raj?src=push", dir: "https://www.google.com/maps/dir/?api=1&destination=1,2", actions: [{ action: "view", title: "View deal" }, { action: "dir", title: "Directions" }, { action: "x", title: "third" }, { action: 5, title: "bad" }] };
  b.listeners.push({ data: { json: () => data }, waitUntil: (p) => pending.push(p) });
  await Promise.all(pending);
  const n = b.shown[0];
  assert.equal(n.title, "🥬 20% off · Tomato");
  assert.equal(n.opts.image, "/api/nearby/pushimg/a?v=1");
  assert.deepEqual(n.opts.actions.map((a) => a.action), ["view", "dir"], "at most two buttons");
  assert.equal(n.opts.data.dir, data.dir);
  // An older notification with no buttons still works.
  const p2 = [];
  b.listeners.push({ data: { json: () => ({ title: "t", body: "b" }) }, waitUntil: (p) => p2.push(p) });
  await Promise.all(p2);
  assert.equal(b.shown[1].opts.actions, undefined);
});

test("tapping Directions opens the map; tapping the notification or View deal opens the shop; a foreign address is never opened", async () => {
  const b = boot();
  const tap = async (action, dir) => {
    const pending = [];
    b.listeners.notificationclick({ action, notification: { close() {}, data: { url: "/nearby/shop/raj?src=push", dir } }, waitUntil: (p) => pending.push(p) });
    await Promise.all(pending);
  };
  await tap("dir", "https://www.google.com/maps/dir/?api=1&destination=1,2");
  assert.deepEqual(b.opened, ["https://www.google.com/maps/dir/?api=1&destination=1,2"]);
  await tap("dir", "https://evil.test/x");
  assert.equal(b.opened.length, 2);
  assert.equal(b.opened[1], "https://app.test/nearby/shop/raj?src=push", "a bad map address falls back to the shop");
  await tap("view", "");
  assert.equal(b.opened[2], "https://app.test/nearby/shop/raj?src=push");
  await tap("", "");
  assert.equal(b.opened[3], "https://app.test/nearby/shop/raj?src=push");
});
