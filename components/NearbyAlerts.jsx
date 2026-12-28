"use client";

import { useEffect, useState } from "react";
import { ALERTS_EVENT, alertsAreOn, alertsSupport, disableAlerts, enableAlerts, hasReminder, remindMe, savedTopics, touchAlerts, updateAlerts, wasTurnedOn } from "@/components/nearbyAlerts";
import { useNb } from "@/components/NbLang";
import { PUSH_TOPICS } from "@/lib/nearbyPushCore";

const HIDE_KEY = "nb_alerts_hide";
const HIDE_DAYS = 14;
const LATER_DAYS = 3; // they closed the phone's question without answering: ask again later, not on the next visit

/** Hide the card for some days (it looks at the time it was hidden). */
const snooze = (days) => {
  try {
    localStorage.setItem(HIDE_KEY, String(Date.now() - (HIDE_DAYS - days) * 86400e3));
  } catch {}
};
const granted = () => {
  try {
    return Notification.permission === "granted";
  } catch {
    return false;
  }
};

/** Is this phone subscribed right now (re-checked when something changes)? null while unknown. */
function useSubscribed(lang) {
  const [on, setOn] = useState(null);
  useEffect(() => {
    let alive = true;
    const check = async () => {
      let loc;
      try {
        const l = JSON.parse(localStorage.getItem("nb_loc") || "null");
        if (l && Number.isFinite(l.lat) && Number.isFinite(l.lng)) loc = { lat: l.lat, lng: l.lng };
      } catch {}
      const now = await alertsAreOn({ loc, lang });
      if (alive) setOn(now);
    };
    check();
    window.addEventListener(ALERTS_EVENT, check);
    return () => {
      alive = false;
      window.removeEventListener(ALERTS_EVENT, check);
    };
  }, []);
  return on;
}

/**
 * The "deals near you, automatically" card on the home screen: choose what you want (vegetables, meals), turn on, change or turn off.
 * Also keeps the rough position fresh for a phone that already has alerts on. Shows nothing on a phone that can't get notifications
 * (except the iPhone "add to Home Screen" hint) or after the customer hid it.
 */
export default function NearbyAlerts({ loc }) {
  const { t, lang } = useNb();
  const subscribed = useSubscribed(lang);
  const [support, setSupport] = useState(null);
  const [hidden, setHidden] = useState(true);
  const [topics, setTopics] = useState(PUSH_TOPICS.map((x) => x.id));
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    setSupport(alertsSupport());
    try {
      const at = Number(localStorage.getItem(HIDE_KEY));
      setHidden(Boolean(at) && Date.now() - at < HIDE_DAYS * 86400e3);
    } catch {
      setHidden(false);
    }
    const saved = savedTopics();
    if (saved) setTopics(saved);
  }, []);

  // A phone with alerts on: tell the server where the customer is now (rounded on the server), so "near you" stays true.
  useEffect(() => {
    if (subscribed && loc) touchAlerts({ loc, lang });
  }, [subscribed, loc?.lat, loc?.lng, lang]);

  if (!support || subscribed === null) return null;
  const toggle = (id) => setTopics((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const why = { blocked: t.alertsBlocked, dismissed: "", fail: t.alertsFail };

  async function turnOn() {
    if (!topics.length && (subscribed || !wasTurnedOn())) return setMsg(t.alertsPickOne); // ("Remind me" only: no kinds chosen is fine)
    setBusy(true);
    setMsg("");
    const r = subscribed ? await updateAlerts({ topics, loc, lang }) : await enableAlerts({ topics, loc, lang });
    setBusy(false);
    if (r.error === "dismissed") snooze(LATER_DAYS);
    if (r.error) return setMsg(why[r.error] ?? t.alertsFail);
    setEditing(false);
  }

  const close = () => {
    snooze(HIDE_DAYS);
    setHidden(true);
  };

  if (!support.ok) {
    if (support.why !== "ios" || hidden) return null;
    return (
      <div className="nb-card flex items-start justify-between gap-3 rounded-2xl p-3.5 text-sm text-stone-700" data-testid="alerts-ios">
        <p>
          <b className="block">{t.alertsTitle}</b>
          {t.alertsIos}
          <span className="mt-1 block text-xs text-stone-500">{t.alertsIosHave}</span>
        </p>
        <button type="button" aria-label="×" onClick={close} className="nb-hit shrink-0 rounded-full px-2.5 py-1 text-lg text-stone-500" data-testid="alerts-ios-hide">×</button>
      </div>
    );
  }
  if (subscribed && !editing) {
    return (
      <section aria-label={t.alertsOn} className="flex items-center justify-between gap-2 rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200" data-testid="alerts-on">
        <p className="text-sm font-bold text-emerald-900">{t.alertsOn}</p>
        <span className="flex gap-2">
          <button type="button" onClick={() => setEditing(true)} className="nb-hit rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-emerald-900 ring-1 ring-emerald-300">{t.alertsChange}</button>
          <button type="button" onClick={disableAlerts} className="nb-hit rounded-lg px-3 py-1.5 text-xs font-bold text-stone-600 ring-1 ring-stone-300">{t.alertsOff}</button>
        </span>
      </section>
    );
  }
  if (!subscribed && hidden) return null;
  // Notifications are blocked for this site: asking again cannot work, so don't. (Right after they refuse, the card stays to say why.)
  if (!subscribed && support.blocked) return null;
  // They already said yes, but the phone couldn't finish (it is retried quietly on every visit): a small line, not the whole question again.
  if (!subscribed && !editing && granted() && wasTurnedOn()) {
    return (
      <section aria-label={t.alertsTitle} className="flex items-center justify-between gap-2 rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200" data-testid="alerts-stuck">
        <p role="status" className="text-sm font-semibold text-amber-900">{t.alertsFail}</p>
        <span className="flex shrink-0 gap-2">
          <button type="button" disabled={busy} onClick={turnOn} className="nb-hit rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-emerald-900 ring-1 ring-emerald-300 disabled:opacity-50">{t.alertsEnable}</button>
          <button type="button" aria-label="×" onClick={close} className="nb-hit rounded-lg px-2.5 py-1.5 text-xs font-bold text-stone-600 ring-1 ring-stone-300">×</button>
        </span>
      </section>
    );
  }
  return (
    <section aria-label={t.alertsTitle} className="nb-card space-y-3 p-4 ring-2 ring-emerald-200" data-testid="alerts-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="nb-t-title">{t.alertsTitle}</h2>
          <p className="nb-t-meta mt-0.5">{t.alertsSub}</p>
        </div>
        {!subscribed && (
          <button type="button" aria-label="×" onClick={close} className="nb-hit shrink-0 rounded-full px-2.5 py-1 text-lg text-stone-500">×</button>
        )}
      </div>
      <div className="flex flex-wrap gap-2" role="group">
        {PUSH_TOPICS.map((x) => (
          <button key={x.id} type="button" aria-pressed={topics.includes(x.id)} onClick={() => toggle(x.id)} className={`nb-pill min-h-10 px-4 py-2 ring-1 transition active:scale-95 ${topics.includes(x.id) ? "bg-emerald-800 text-white ring-emerald-800" : "bg-white text-stone-700 ring-stone-300"}`} data-testid={`topic-${x.id}`}>
            {x.emoji} {x[lang] || x.en}
          </button>
        ))}
      </div>
      {!loc && !subscribed && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{t.alertsNeedLoc}</p>}
      {msg && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{msg}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={busy || (!loc && !subscribed)} onClick={turnOn} className="flex-1 rounded-xl bg-emerald-700 py-3 text-sm font-extrabold text-white disabled:opacity-50" data-testid="alerts-enable">{subscribed ? t.alertsSave : t.alertsEnable}</button>
        {subscribed && <button type="button" onClick={() => setEditing(false)} className="rounded-xl px-4 text-sm font-bold text-stone-600 ring-1 ring-stone-300">×</button>}
      </div>
      <p className="text-xs text-stone-500">{t.alertsPrivacy}</p>
    </section>
  );
}

/** "Remind me before it ends" on the product sheet. */
export function RemindButton({ deal }) {
  const { t, lang } = useNb();
  const [state, setState] = useState("idle"); // idle | busy | on
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  useEffect(() => {
    setOk(alertsSupport().ok);
    setState(hasReminder(deal.id) ? "on" : "idle");
    setMsg("");
  }, [deal.id]);
  if (!ok) return null;
  async function go() {
    setState("busy");
    setMsg("");
    let loc;
    try {
      const l = JSON.parse(localStorage.getItem("nb_loc") || "null");
      if (l && Number.isFinite(l.lat) && Number.isFinite(l.lng)) loc = { lat: l.lat, lng: l.lng };
    } catch {}
    const r = await remindMe({ dealId: deal.id, loc, lang });
    if (r.ok) return setState("on");
    setState("idle");
    setMsg(r.error === "blocked" ? t.alertsBlocked : r.error === "soon" ? t.remindSoon : r.error === "dismissed" ? "" : t.remindFail);
  }
  return (
    <div>
      <button type="button" onClick={go} disabled={state !== "idle"} className={`w-full rounded-2xl py-3 text-center text-sm font-extrabold ring-1 active:scale-[0.98] ${state === "on" ? "bg-emerald-50 text-emerald-900 ring-emerald-300" : "bg-white text-stone-800 ring-stone-300"}`} data-testid="remind-btn">
        {state === "on" ? t.remindOn : t.remindMe}
      </button>
      {msg && <p role="alert" className="mt-1 text-xs text-red-700">{msg}</p>}
    </div>
  );
}
