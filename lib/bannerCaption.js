// Words and reminders that go with a banner when an owner posts it on
// Instagram, Facebook or WhatsApp. Plain functions, safe in the browser.
// Nothing here mentions ratings or reviews.

export const CAPTION_KINDS = [
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" },
  { id: "whatsapp", label: "WhatsApp" },
];

const HASHTAGS = {
  food: ["foodie", "instafood", "foodlover", "yummy", "freshfood", "tastyfood"],
  beauty: ["salon", "beauty", "haircare", "makeover", "selfcare", "glowup"],
  health: ["health", "wellness", "healthcare", "clinic", "staywell", "checkup"],
  fitness: ["fitness", "gym", "workout", "fitnessmotivation", "healthylifestyle", "gymlife"],
  shop: ["shopping", "fashion", "newarrivals", "style", "shoplocal", "deals"],
  education: ["education", "learning", "classes", "students", "coaching", "study"],
  services: ["service", "repair", "trusted", "quality", "reliable", "expert"],
  general: ["specialoffer", "dontmiss", "newoffer", "limitedtime"],
};
const GENERIC = ["offer", "sale", "supportlocal", "localbusiness"];

/** "Shah Sweets & Co." → "shahsweetsco" (only plain letters and numbers, or "" when there are none). */
const shopTag = (name) => String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 28);

export function hashtagsFor(categoryId, shopName, max = 10) {
  const tags = [...(HASHTAGS[categoryId] || HASHTAGS.general), ...GENERIC];
  const own = shopTag(shopName);
  const list = [...(own.length >= 3 ? [own] : []), ...tags];
  return [...new Set(list)].slice(0, max).map((t) => `#${t}`);
}

/**
 * The caption for a post.
 * kind: "instagram" (hashtags, "link in bio"), "facebook" / "whatsapp" (a link that works).
 */
export function buildCaption({ kind = "instagram", headline, shopName, categoryId, code, endsLabel, phone, link }) {
  const lines = [];
  const head = String(headline || "").trim();
  if (head) lines.push(head);
  const facts = [];
  if (code) facts.push(`🎟️ Show code ${code} at the counter`);
  if (endsLabel) facts.push(`⏰ Valid till ${endsLabel}`);
  if (shopName) facts.push(`📍 ${shopName}`);
  if (phone) facts.push(`📞 ${phone}`);
  if (facts.length) lines.push("", ...facts);
  if (kind === "instagram") lines.push("", "👉 Link in bio: follow us for more offers");
  else if (link) lines.push("", `👉 Follow us for more offers: ${link}`);
  if (kind === "instagram") lines.push("", hashtagsFor(categoryId, shopName).join(" "));
  return lines.join("\n");
}

/** Copy text to the clipboard (works on older phones too). Returns true on success. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

// ── calendar reminders: the phone's own calendar reminds the owner, no server needed ──

const stamp = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, ""); // 20261218T113000Z
const icsEscape = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Fold long lines at 75 bytes, as calendar files require (never inside a character). */
function fold(line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > 72) {
      out.push(cur);
      cur = " " + ch;
      bytes = 1 + n;
    } else {
      cur += ch;
      bytes += n;
    }
  }
  out.push(cur);
  return out.join("\r\n");
}

/** A calendar file (.ics) with one event and an alarm at the start time. */
export function icsFile({ title, description, url, start, minutes = 15, uid }) {
  const end = new Date(start.getTime() + minutes * 60000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Review Booster//Post reminder//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${icsEscape(title)}`,
    `DESCRIPTION:${icsEscape(description)}`,
    ...(url ? [`URL:${url}`] : []),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsEscape(title)}`,
    "TRIGGER:PT0M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** A link that opens "add event" in Google Calendar (phone app or browser). */
export function googleCalendarUrl({ title, details, start, minutes = 15 }) {
  const end = new Date(start.getTime() + minutes * 60000);
  const q = new URLSearchParams({ action: "TEMPLATE", text: title, details, dates: `${stamp(start)}/${stamp(end)}` });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
