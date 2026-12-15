// Shop page (menu + mini website): shared rules. No server code here, so the
// owner's editor and the customer pages can both use it.

export const ACCENTS = {
  amber: { label: "Gold", main: "#b45309", soft: "#fef3c7", deep: "#78350f" },
  emerald: { label: "Emerald", main: "#047857", soft: "#d1fae5", deep: "#064e3b" },
  rose: { label: "Rose", main: "#be123c", soft: "#ffe4e6", deep: "#881337" },
  indigo: { label: "Indigo", main: "#4338ca", soft: "#e0e7ff", deep: "#312e81" },
  teal: { label: "Ocean", main: "#0f766e", soft: "#ccfbf1", deep: "#134e4a" },
  noir: { label: "Noir", main: "#292524", soft: "#e7e5e4", deep: "#0c0a09" },
};
export const accentOf = (id) => ACCENTS[id] || ACCENTS.amber;

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const LIMITS = { sections: 12, items: 150, name: 60, price: 12, desc: 140, tagline: 90, about: 300, address: 160 };

export const defaultHours = () => DAY_NAMES.map(() => ({ open: "09:00", close: "21:00", closed: false }));

/** India time right now: { day: 0 (Mon) – 6 (Sun), minutes since midnight, date: "YYYY-MM-DD" }. */
export function istNow(now = new Date()) {
  const t = new Date(now.getTime() + 5.5 * 3600e3);
  return { day: (t.getUTCDay() + 6) % 7, minutes: t.getUTCHours() * 60 + t.getUTCMinutes(), date: t.toISOString().slice(0, 10) };
}

const toMin = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export function fmtTime(hhmm) {
  const m = toMin(hhmm);
  if (m == null) return "";
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  return `${h % 12 || 12}${mm === "00" ? "" : `:${mm}`} ${h < 12 ? "am" : "pm"}`;
}

/** Is the shop open now? { open, label } or null when no hours are set. */
export function openStatus(hours, now = new Date()) {
  if (!Array.isArray(hours) || hours.length !== 7) return null;
  const { day, minutes } = istNow(now);
  const span = (i) => {
    const h = hours[i];
    if (!h || h.closed) return null;
    const a = toMin(h.open);
    let b = toMin(h.close);
    if (a == null || b == null) return null;
    if (b <= a) b += 1440; // closes after midnight
    return [a, b];
  };
  const today = span(day);
  if (today && minutes >= today[0] && minutes < today[1]) {
    const left = today[1] - minutes;
    return { open: true, label: left <= 60 ? `Closes soon · ${fmtTime(hours[day].close)}` : `Open now · until ${fmtTime(hours[day].close)}` };
  }
  // Still inside yesterday's after-midnight hours?
  const prev = span((day + 6) % 7);
  if (prev && prev[1] > 1440 && minutes + 1440 < prev[1]) return { open: true, label: `Open now · until ${fmtTime(hours[(day + 6) % 7].close)}` };
  if (today && minutes < today[0]) return { open: false, label: `Closed · opens ${fmtTime(hours[day].open)}` };
  for (let i = 1; i <= 7; i++) {
    const d = (day + i) % 7;
    if (span(d)) return { open: false, label: `Closed · opens ${i === 1 ? "tomorrow" : DAY_NAMES[d]} ${fmtTime(hours[d].open)}` };
  }
  return { open: false, label: "Closed" };
}

export const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, "x");

/**
 * Turn a pasted menu into sections. "Starters:" (or an ALL-CAPS line) starts a
 * section; "Paneer Tikka - 220", "Paneer Tikka 220" or "Paneer Tikka ₹220" are items.
 */
export function parseMenuText(text) {
  const sections = [];
  let cur = null;
  const ensure = (name = "Menu") => {
    if (!cur) {
      cur = { id: newId(), name, items: [] };
      sections.push(cur);
    }
    return cur;
  };
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.replace(/^[\s•*\-–—·]+/, "").trim();
    if (!line) continue;
    const head = /^(.{1,60}?)\s*:\s*$/.exec(line);
    if (head) {
      cur = { id: newId(), name: head[1].trim(), items: [] };
      sections.push(cur);
      continue;
    }
    const m = /^(.*?)[\s\-–—:.]*(?:₹|rs\.?|inr)?\s*(\d+(?:[.,]\d+)?)(?:\s*\/-)?\s*$/i.exec(line);
    if (m && m[1].trim()) {
      ensure().items.push({ id: newId(), name: m[1].trim().slice(0, LIMITS.name), price: m[2].slice(0, LIMITS.price), desc: "", veg: "", soldOutOn: "" });
    } else if (line === line.toUpperCase() && /[A-Z]/.test(line) && line.length <= 40) {
      cur = { id: newId(), name: line.replace(/\b(\w)(\w*)/g, (_, a, b) => a + b.toLowerCase()), items: [] };
      sections.push(cur);
    } else {
      ensure().items.push({ id: newId(), name: line.slice(0, LIMITS.name), price: "", desc: "", veg: "", soldOutOn: "" });
    }
  }
  return sections.filter((s) => s.items.length);
}
