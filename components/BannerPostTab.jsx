"use client";

import { useState } from "react";
import { CAPTION_KINDS, copyText, googleCalendarUrl, icsFile } from "@/lib/bannerCaption";

const field = "mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500";
const chip = (on) => `rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap ${on ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`;

const two = (n) => String(n).padStart(2, "0");
const dateValue = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/**
 * "Post" tab of the banner editor: the caption, buttons to open Instagram / Facebook,
 * a reminder in the phone's own calendar, and the owner's tracked link.
 */
export default function BannerPostTab({ caption, onCaption, kind, onKind, onReset, headline, shopSlug, instagramUrl, facebookUrl, setMsg }) {
  const [day, setDay] = useState(() => dateValue(new Date(Date.now() + 86400e3)));
  const [time, setTime] = useState("17:00");

  const link = (source) => `${window.location.origin}/r/${shopSlug}/offers?from=${source}`;
  const igHref = /^https:\/\//.test(instagramUrl || "") ? instagramUrl : "https://www.instagram.com/";
  const fbHref = /^https:\/\//.test(facebookUrl || "") ? facebookUrl : "https://www.facebook.com/";

  async function copy(text, done) {
    setMsg((await copyText(text)) ? done : "Couldn’t copy. Press and hold the text to copy it.");
  }

  function reminder() {
    const start = new Date(`${day}T${time}`);
    if (Number.isNaN(start.getTime()) || start.getTime() <= Date.now()) {
      setMsg("Pick a day and time in the future.");
      return null;
    }
    const url = `${window.location.origin}/app/dashboard/offers`;
    const title = `Post your offer: ${String(headline || "").replace(/\s+/g, " ").trim().slice(0, 60)}`;
    const description = `Time to post your offer!\nOpen ${url} → Make banner, then share it.\n\nCaption to paste:\n${caption}`;
    return { start, url, title, description };
  }

  function addGoogle() {
    const r = reminder();
    if (!r) return;
    window.open(googleCalendarUrl({ title: r.title, details: r.description, start: r.start }), "_blank", "noopener");
    setMsg("Google Calendar opened. Tap Save to set your reminder.");
  }

  function addFile() {
    const r = reminder();
    if (!r) return;
    const text = icsFile({ title: r.title, description: r.description, url: r.url, start: r.start, uid: `${Date.now()}-${shopSlug}@reviewbooster` });
    const blobUrl = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    if (ios) window.open(blobUrl, "_blank");
    else {
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = "post-reminder.ics";
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    setMsg("Open the downloaded file to add the reminder to your calendar.");
  }

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">1. Caption</h3>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Where you will post">
          {CAPTION_KINDS.map((k) => (
            <button key={k.id} type="button" onClick={() => onKind(k.id)} className={chip(kind === k.id)} aria-pressed={kind === k.id}>
              {k.label}
            </button>
          ))}
        </div>
        <textarea value={caption} onChange={(e) => onCaption(e.target.value.slice(0, 2200))} rows={9} className={field} aria-label="Caption" />
        <div className="flex gap-2">
          <button type="button" onClick={() => copy(caption, "Caption copied. Paste it into your post.")} className="flex-1 rounded-lg bg-stone-900 px-3 py-2.5 text-sm font-semibold text-white">
            📋 Copy caption
          </button>
          <button type="button" onClick={onReset} className="rounded-lg bg-stone-100 px-3 py-2.5 text-xs font-medium text-stone-700">
            Reset
          </button>
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">2. Post it</h3>
        <p className="text-xs text-muted">Tap Download or Share below to get the picture, then open your page and add it with the caption.</p>
        <div className="grid grid-cols-2 gap-2">
          <a href={igHref} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-stone-100 px-3 py-2.5 text-center text-sm font-semibold text-stone-800">
            Open Instagram ↗
          </a>
          <a href={fbHref} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-stone-100 px-3 py-2.5 text-center text-sm font-semibold text-stone-800">
            Open Facebook ↗
          </a>
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">3. Remind me to post</h3>
        <p className="text-xs text-muted">Your phone’s calendar will remind you at this time, with the caption inside.</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-xs font-medium text-muted">Day</span>
            <input type="date" value={day} min={dateValue(new Date())} onChange={(e) => setDay(e.target.value)} className={field} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted">Time</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={field} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={addGoogle} className="rounded-lg bg-stone-100 px-3 py-2.5 text-sm font-semibold text-stone-800">
            Google Calendar
          </button>
          <button type="button" onClick={addFile} className="rounded-lg bg-stone-100 px-3 py-2.5 text-sm font-semibold text-stone-800">
            Phone calendar
          </button>
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">4. Your link</h3>
        <p className="text-xs text-muted">Put it in your Instagram bio. Customers who tap it can follow you, call you or get directions. You see how many came, on the Offers page.</p>
        <div className="grid grid-cols-3 gap-2">
          {CAPTION_KINDS.map((k) => (
            <button key={k.id} type="button" onClick={() => copy(link(k.id), `${k.label} link copied.`)} className="rounded-lg bg-stone-100 px-2 py-2.5 text-xs font-semibold text-stone-800">
              Copy {k.label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
