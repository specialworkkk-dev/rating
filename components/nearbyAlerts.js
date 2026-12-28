// Notifications in the Nearby Deals app: turning them on and off, and "Remind me". Browser only.
import { isEco } from "@/components/nearbyEco";
const SW = "/nearby-sw.js";
const SCOPE = "/nearby";
export const ALERTS_EVENT = "nb-alerts";

function base64ToBytes(b64) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** What this phone can do: { ok, why } where why is "ios" (add to Home Screen first), "inapp" or "none" when it can't. */
export function alertsSupport() {
  const ua = navigator.userAgent || "";
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
  const can = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (/FBAN|FBAV|Instagram|Line\/|; wv\)/.test(ua)) return { ok: false, why: "inapp" };
  if (ios && !standalone) return { ok: false, why: "ios" };
  return can ? { ok: true, blocked: Notification.permission === "denied" } : { ok: false, why: "none" };
}

async function registration() {
  const reg = (await navigator.serviceWorker.getRegistration(SCOPE)) || (await navigator.serviceWorker.register(SW, { scope: SCOPE, updateViaCache: "none" }));
  await navigator.serviceWorker.ready;
  return reg;
}

/** This phone's subscription, if it has one and the server knows it. null otherwise. */
export async function currentAlertSub() {
  try {
    let reg = await navigator.serviceWorker.getRegistration(SCOPE);
    if (!reg) reg = (await navigator.serviceWorker.getRegistrations()).find((r) => new URL(r.scope).pathname.replace(/\/$/, "") === SCOPE); // some browsers answer the first question too early after a restart
    return reg ? await reg.pushManager.getSubscription() : null;
  } catch {
    return null;
  }
}

/** Did this phone's customer turn alerts on here (and not turn them off since)? Kept on the phone, so a lost subscription can be put back without asking again. */
export const wasTurnedOn = () => {
  try {
    return localStorage.getItem("nb_push") != null;
  } catch {
    return false;
  }
};

/**
 * Is this phone subscribed? true / false. A phone that was turned on and has the permission, but whose browser has lost the
 * subscription (the browser can drop one), is quietly subscribed again: the permission is already given, so nothing is asked.
 */
export async function alertsAreOn({ loc, lang } = {}) {
  let granted = false;
  try {
    granted = "Notification" in window && Notification.permission === "granted";
  } catch {}
  if (!granted) return false;
  if (await currentAlertSub()) return true;
  if (!wasTurnedOn()) return false;
  const r = await enableAlerts({ topics: savedTopics() || [], loc, lang });
  return Boolean(r.ok);
}

const post = (url, method, body) => fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const changed = () => window.dispatchEvent(new Event(ALERTS_EVENT));

/** Ask for permission, subscribe, and tell the server what the customer wants. Returns { ok } or { error: "blocked" | "dismissed" | "fail" }. */
export async function enableAlerts({ topics, loc, lang }) {
  try {
    const permission = await Notification.requestPermission();
    if (permission === "denied") return { error: "blocked" };
    if (permission !== "granted") return { error: "dismissed" };
    // They said yes: remember it now, so a hiccup below (weak internet, a slow browser) never makes the app ask them all over
    // again. The next time the app opens it finishes the job quietly (alertsAreOn).
    try {
      localStorage.setItem("nb_push", JSON.stringify({ topics }));
    } catch {}
    const reg = await registration();
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "") }));
    const res = await post("/api/nearby/push", "POST", { subscription: sub.toJSON(), topics, lat: loc?.lat, lng: loc?.lng, lang });
    if (!res.ok) return { error: "fail" };
    changed();
    return { ok: true };
  } catch {
    return { error: "fail" };
  }
}

/** Change the kinds of deal (the position is refreshed too). */
export async function updateAlerts({ topics, loc, lang }) {
  const sub = await currentAlertSub();
  if (!sub) return { error: "fail" };
  const res = await post("/api/nearby/push", "PATCH", { endpoint: sub.endpoint, topics, lat: loc?.lat, lng: loc?.lng, lang }).catch(() => null);
  if (!res?.ok) return { error: "fail" };
  const json = await res.json().catch(() => ({}));
  if (json.known === false) return enableAlerts({ topics, loc, lang }); // the server had forgotten this phone
  try {
    localStorage.setItem("nb_push", JSON.stringify({ topics }));
  } catch {}
  changed();
  return { ok: true };
}

/** The app was opened with a position: keep "near you" true. Quiet; does nothing without a subscription. */
export async function touchAlerts({ loc, lang }) {
  const sub = await currentAlertSub();
  if (!sub) return;
  // Not on every open: only when the phone has moved about a kilometre, it has been 6 hours (a day in economy mode; the server keeps the position for a week), or the browser gave it a new subscription.
  try {
    const last = JSON.parse(localStorage.getItem("nb_touch") || "null");
    if (last && last.ep === sub.endpoint && Date.now() - last.at < (isEco() ? 24 : 6) * 3600e3 && Math.abs(last.lat - loc.lat) < 0.01 && Math.abs(last.lng - loc.lng) < 0.01 && last.lang === lang) return;
  } catch {}
  try {
    localStorage.setItem("nb_touch", JSON.stringify({ lat: loc.lat, lng: loc.lng, lang, at: Date.now(), ep: sub.endpoint }));
  } catch {}
  const res = await fetch("/api/nearby/push", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint, lat: loc.lat, lng: loc.lng, lang }), keepalive: true }).catch(() => null);
  const json = res?.ok ? await res.json().catch(() => ({})) : {};
  if (json.known === false && wasTurnedOn()) await enableAlerts({ topics: savedTopics() || [], loc, lang }); // the server had forgotten this phone: tell it again (no question: the permission is given)
}

export async function disableAlerts() {
  const sub = await currentAlertSub();
  if (sub) {
    await post("/api/nearby/push", "DELETE", { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  try {
    localStorage.removeItem("nb_push");
  } catch {}
  changed();
}

export const savedTopics = () => {
  try {
    const v = JSON.parse(localStorage.getItem("nb_push") || "null");
    return Array.isArray(v?.topics) ? v.topics : null;
  } catch {
    return null;
  }
};

const remindKey = (id) => `nb_rem_${id}`;
export const hasReminder = (dealId) => {
  try {
    return localStorage.getItem(remindKey(dealId)) === "1";
  } catch {
    return false;
  }
};

/** "Remind me" on one product (turns alerts on first, with no topics, if needed). Returns { ok } or { error: "blocked" | "dismissed" | "soon" | "fail" }. */
export async function remindMe({ dealId, loc, lang, retried = false }) {
  let sub = await currentAlertSub();
  if (!sub) {
    const r = await enableAlerts({ topics: savedTopics() || [], loc, lang });
    if (r.error) return r;
    sub = await currentAlertSub();
  }
  if (!sub) return { error: "fail" };
  const res = await post("/api/nearby/push/remind", "POST", { endpoint: sub.endpoint, dealId, on: true }).catch(() => null);
  if (!res) return { error: "fail" };
  if (res.status === 409) {
    const j = await res.json().catch(() => ({}));
    if (/soon/i.test(j.error || "")) return { error: "soon" };
    if (!retried && /turn on/i.test(j.error || "")) {
      const r = await enableAlerts({ topics: savedTopics() || [], loc, lang });
      return r.error ? r : remindMe({ dealId, loc, lang, retried: true });
    }
  }
  if (!res.ok) return { error: "fail" };
  try {
    localStorage.setItem(remindKey(dealId), "1");
  } catch {}
  return { ok: true };
}
