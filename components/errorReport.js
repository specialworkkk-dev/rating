// Tells the server about an error on this phone, for Admin → Services → Errors. Only the message and the place in the code go, never who it is.
const MAX_A_VISIT = 5;
let sent = 0;
let watching = false;
const told = new Set();

export function reportError(err) {
  try {
    const message = String(err?.message || err || "").slice(0, 500);
    const key = `${location.pathname}|${message}`;
    if (!message || sent >= MAX_A_VISIT || told.has(key) || navigator.onLine === false) return;
    told.add(key);
    sent += 1;
    const name = err?.name && err.name !== "Error" && !message.startsWith(err.name) ? `${err.name}: ` : "";
    fetch("/api/errors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: location.pathname, message: name + message, stack: String(err?.stack || "").slice(0, 3000) }), keepalive: true }).catch(() => {});
  } catch {}
}

export function watchErrors() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  window.addEventListener("error", (e) => {
    if (e.error || e.message) reportError(e.error || e.message); // (a picture that doesn't load has neither)
  });
  window.addEventListener("unhandledrejection", (e) => reportError(e.reason));
}
