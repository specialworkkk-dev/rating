// A shop's opening hours for the Nearby Deals app ("Open now · closes 9 PM"). Optional: a shop with no hours shows nothing.
// Pure, so tests and the browser can use it. Times are India time, on a 24-hour "HH:MM" clock.

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const IST_MS = 5.5 * 3_600_000;
const SOON_MIN = 60; // "closing soon" within this many minutes

const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/**
 * Check what an owner typed: { open: "09:00", close: "21:00", closedDay: 0-6 (0 = Sunday) or "" / null for none }.
 * Both times empty (and no closed day) means "no hours": returns { data: null }. Returns { data } or { error }.
 * A closing time earlier than the opening time means the shop stays open past midnight (18:00 to 02:00).
 */
export function cleanHours(input) {
  const b = input && typeof input === "object" ? input : {};
  const open = typeof b.open === "string" ? b.open.trim() : "";
  const close = typeof b.close === "string" ? b.close.trim() : "";
  const closedRaw = b.closedDay === "" || b.closedDay == null ? null : Number(b.closedDay);
  if (!open && !close && closedRaw == null) return { data: null };
  if (!TIME_RE.test(open) || !TIME_RE.test(close)) return { error: "Choose both the opening and the closing time" };
  if (open === close) return { error: "The opening and closing time can’t be the same" };
  if (closedRaw != null && !(Number.isInteger(closedRaw) && closedRaw >= 0 && closedRaw <= 6)) return { error: "Choose a day of the week" };
  return { data: { open, close, closedDay: closedRaw } };
}

/** The India-time clock of a moment: { day: 0-6, t: minutes since midnight }. */
export function istClock(now = new Date()) {
  const d = new Date(now.getTime() + IST_MS);
  return { day: d.getUTCDay(), t: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

/**
 * Is the shop open right now? `h` is the stored { open, close, closedDay } (or the short { o, c, x } the app receives).
 * Returns null when there are no usable hours, else
 * { open: true, closes: "21:00", soon } or { open: false, opens: "09:00", opensIn: days from today (0 = later today, 1 = tomorrow ...), opensDay: 0-6, closedToday }.
 */
export function hoursStatus(h, now = new Date()) {
  const open = h?.open ?? h?.o;
  const close = h?.close ?? h?.c;
  const rawClosed = h?.closedDay ?? h?.x;
  const closedDay = Number.isInteger(rawClosed) ? rawClosed : null;
  if (typeof open !== "string" || typeof close !== "string" || !TIME_RE.test(open) || !TIME_RE.test(close) || open === close) return null;
  const o = mins(open);
  const c = mins(close);
  const overnight = c < o;
  const { day, t } = istClock(now);
  const prev = (day + 6) % 7;
  const isOpen = overnight ? (t >= o && day !== closedDay) || (t < c && prev !== closedDay) : day !== closedDay && t >= o && t < c;
  if (isOpen) {
    const left = overnight && t >= o ? 24 * 60 - t + c : c - t;
    return { open: true, closes: close, soon: left <= SOON_MIN };
  }
  // Closed: when does it next open?
  for (let i = 0; i <= 7; i++) {
    const d = (day + i) % 7;
    if (d === closedDay) continue;
    if (i === 0 && t >= o) continue; // today's opening time has passed (it was open earlier, or it is a closed day's overnight tail)
    return { open: false, opens: open, opensIn: i, opensDay: d, closedToday: day === closedDay };
  }
  return null; // closed every day (can't happen: only one closed day is allowed)
}

/** "9 PM" / "9:30 PM" in the customer's language (or the 24-hour clock where that is the habit). */
export function fmtClock(hhmm, lang = "en") {
  const h = Number(hhmm.slice(0, 2));
  const m = Number(hhmm.slice(3, 5));
  const loc = lang === "hi" ? "hi-IN" : lang === "gu" ? "gu-IN" : "en-IN";
  try {
    const d = new Date(Date.UTC(2024, 0, 1, h, m));
    return new Intl.DateTimeFormat(loc, { hour: "numeric", ...(m ? { minute: "2-digit" } : {}), hour12: true, timeZone: "UTC" }).format(d).replace(/\u202f/g, " ");
  } catch {
    return hhmm;
  }
}

/** "Mon" / "सोम" / "સોમ" for a day number (0 = Sunday). */
export function fmtWeekday(day, lang = "en", long = false) {
  const loc = lang === "hi" ? "hi-IN" : lang === "gu" ? "gu-IN" : "en-IN";
  try {
    return new Intl.DateTimeFormat(loc, { weekday: long ? "long" : "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 7 + day))); // 7 Jan 2024 was a Sunday
  } catch {
    return String(day);
  }
}
