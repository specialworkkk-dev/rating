import Link from "next/link";
import TrendChart, { dayLabel, niceMax } from "@/components/TrendChart";
import { goRate } from "@/lib/goingCore";
import { PUSH_SLOTS } from "@/lib/nearbyPushCore";
import { smooth, smoothSpan } from "@/lib/trendingCore";

const BLUE = "#2563eb";

/** One shop people go to: the plain numbers, then its own directions graph. */
function ShopCard({ s, keys, top, days }) {
  const line = smooth(s.series, smoothSpan(days));
  const rate = goRate(s.open, s.directions, s.call);
  return (
    <li className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200" data-testid="going-shop">
      <div>
        <b className="text-base leading-snug break-words">
          {s.deleted ? s.name : <Link href={`/app/admin/shops/${s.shopId}`} className="underline">{s.name}</Link>}
        </b>
        {s.area && <p className="text-xs text-muted">{s.area}</p>}
      </div>
      <dl className={`grid gap-2 text-center ${s.arrived > 0 ? "grid-cols-2" : "grid-cols-3"}`}>
        {[
          ["🚶 Directions", s.directions, rate == null ? null : `${rate}% of openers went on`],
          ["📞 Calls", s.call, null],
          ["👀 Opened", s.open, null],
          ...(s.arrived > 0 ? [["✅ Arrived", s.arrived, "reached the shop"]] : []),
        ].map(([k, v, note]) => (
          <div key={k} className="rounded-xl bg-stone-50 px-2 py-2 ring-1 ring-stone-200">
            <dt className="text-[11px] font-medium text-stone-600">{k}</dt>
            <dd className="text-xl leading-tight font-extrabold tabular-nums">{v}</dd>
            {note && <dd className="text-[10px] text-muted">{note}</dd>}
          </div>
        ))}
      </dl>
      <TrendChart keys={keys} values={line} top={top} color={BLUE} label={`${s.name}: people who asked for directions per day, last ${days} days`} />
    </li>
  );
}

const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const JOBS = [...PUSH_SLOTS.map((s) => ({ id: s.id, label: `${s.topic === "veg" ? "🥬" : "🍲"} ${s.id[0].toUpperCase()}${s.id.slice(1)}`, time: `${s.time} IST`, url: `/api/cron/nearby-push?slot=${s.id}` })), { id: "remind", label: "⏰ Reminders", time: "every 15–30 min", url: "/api/cron/nearby-remind" }];

/** Why a run sent little or nothing, in plain words (or "" when there is nothing to explain). */
function runNote(r) {
  if (!r?.at) return "";
  if (r.status === "off") return `Not sent: the notification keys are not working (${r.reason || "check the keys in Vercel"}).`;
  const bits = [];
  if (r.candidates === 0) bits.push("no phone is waiting for this");
  const w = r.why;
  if (w?.noShop) bits.push(`${w.noShop} phone${w.noShop === 1 ? "" : "s"} had no shop within 3 km`);
  if (w?.closed) bits.push(`${w.closed} had only shops that are closed at this time or on their weekly day off`);
  if (w?.noDeal) bits.push(`${w.noDeal} had open shops but none with a live deal of this kind`);
  if (r.capped) bits.push(`${r.capped} had already got 3 today`);
  if (r.failed) bits.push(`${r.failed} could not be reached (tried again next time)`);
  if (r.remaining) bits.push(r.carryOn ? `${r.remaining} phone${r.remaining === 1 ? "" : "s"} still waiting: the next reminders run goes on with them` : `${r.remaining} phone${r.remaining === 1 ? "" : "s"} not reached`);
  if (r.removed) bits.push(`${r.removed} phone${r.removed === 1 ? "" : "s"} removed (notifications turned off there)`);
  return r.sent > 0 && !bits.length ? "" : bits.length ? `${r.candidates ? `${r.candidates} phone${r.candidates === 1 ? "" : "s"} checked: ` : ""}${bits.join("; ")}.` : "";
}

/** Is the notification system connected? The keys, and when each job last ran (an outside scheduler has to call them). */
function PushStatus({ push }) {
  const keysOk = push.keys === "ok";
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-stone-200" data-testid="push-status">
      <h3 className="font-bold">🔔 Notifications: is it connected?</h3>
      <p className={`mt-1 inline-block rounded-full px-2.5 py-1 text-xs font-bold ${keysOk ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`} data-testid="push-keys">
        {keysOk ? "✓ Notification keys are set" : `⚠ Notification keys: ${push.keys}. Set the VAPID keys in Vercel.`}
      </p>
      <p className="mt-2 text-xs text-muted">An outside scheduler (like cron-job.org) must open each address below at its time, with the header <code>Authorization: Bearer &lt;CRON_SECRET&gt;</code>. “Last run” shows whether that is happening.</p>
      <ul className="mt-2 divide-y divide-stone-100 text-sm">
        {JOBS.map((j) => {
          const r = push.runs[j.id];
          return (
            <li key={j.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5" data-testid={`push-job-${j.id}`}>
              <b className="w-28">{j.label}</b>
              <span className="w-32 text-xs text-muted">{j.time}</span>
              <code className="min-w-48 flex-1 text-xs break-all text-stone-600">{j.url}</code>
              <span className={`text-xs font-medium ${r?.at ? "text-emerald-800" : "text-amber-800"}`}>{r?.at ? `Last run ${when.format(new Date(r.at))} · ${r.sent} sent` : "Never run yet"}</span>
              {runNote(r) && <span className={`basis-full pl-0 text-xs ${r?.status === "off" ? "font-semibold text-red-700" : "text-stone-600"}`} data-testid={`push-why-${j.id}`}>{runNote(r)}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Customers going to shops: all shops together, then the shops with the most directions, plus how many phones get notifications. */
export default function GoingBoard({ report }) {
  const { keys, days, series, totals, shops, subscribers, withTopics, push } = report;
  const span = smoothSpan(days);
  const all = smooth(series.directions, span);
  const allTop = niceMax(Math.max(0, ...all));
  const shopTop = niceMax(Math.max(0, ...shops.flatMap((s) => smooth(s.series, span))));
  const rate = goRate(totals.open, totals.directions, totals.call);
  const peak = series.directions.reduce((b, v, i) => (v > b.v ? { v, i } : b), { v: 0, i: -1 });
  return (
    <section className="space-y-4 rounded-3xl bg-sky-50/60 p-4 ring-1 ring-sky-200" data-testid="going-board" aria-label="Customers going to shops">
      <div>
        <h2 className="text-lg font-bold">🚶 Customers going to shops</h2>
        <p className="text-xs text-muted">
          People who tapped Directions or Call in the Nearby Deals app in the last {days} days. One person counts once per shop per day.
        </p>
        <a href={`/api/admin/deals/trending/export?kind=going&days=${days}`} download className="mt-2 inline-block rounded-xl bg-white px-3.5 py-2 text-sm font-semibold ring-1 ring-stone-300 hover:bg-stone-50" data-testid="going-download">
          ⬇ Download per day and per shop (CSV)
        </a>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
        {[
          ["🚶 Directions", totals.directions, "going to shops", "going-directions"],
          ["📞 Calls", totals.call, "asked to call", "going-calls"],
          ["👀 Shops opened", totals.open, rate == null ? "" : `${rate}% went on to go or call`, "going-opens"],
          ["🔔 Notifications on", subscribers, `${withTopics} want daily deals`, "going-subs"],
          ...(totals.arrived > 0 ? [["✅ Arrived at shops", totals.arrived, "counted earlier", "going-arrived"]] : []),
        ].map(([k, v, note, id]) => (
          <div key={k} className="rounded-xl bg-white px-2 py-2.5 ring-1 ring-stone-200" data-testid={id}>
            <dt className="text-[11px] font-medium text-stone-600">{k}</dt>
            <dd className="text-2xl leading-tight font-extrabold tabular-nums">{v}</dd>
            {note && <dd className="text-[10px] text-muted">{note}</dd>}
          </div>
        ))}
      </dl>
      <div className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
        <p className="text-sm font-bold">People asking for directions, every day{span > 1 ? ` (${span}-day average)` : ""}</p>
        <TrendChart width={760} keys={keys} values={all} top={allTop} color={BLUE} label={`People who asked for directions per day, all shops, last ${days} days`} />
        <p className="text-[11px] text-muted">{peak.v > 0 ? `Busiest day: ${dayLabel(keys[peak.i])} (${peak.v} people)` : "Nobody has asked for directions in this period yet."}</p>
      </div>
      <div>
        <h3 className="font-bold">Shops people go to most</h3>
        <p className="mb-2 text-xs text-muted">Most directions first. All graphs use the same scale, from 0 to {shopTop}.</p>
        {shops.length === 0 ? (
          <p className="rounded-2xl bg-white px-4 py-5 text-center text-sm text-muted">No directions or calls in this period yet.</p>
        ) : (
          <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {shops.map((s) => (
              <ShopCard key={s.shopId} s={s} keys={keys} top={shopTop} days={days} />
            ))}
          </ol>
        )}
      </div>
      <PushStatus push={push} />
    </section>
  );
}
