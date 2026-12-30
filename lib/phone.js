// Phone numbers for shop contacts (Indian numbers first). Safe in the browser.

/**
 * Tidy a typed number. Returns { value } (display form) or { error }.
 * Indian mobiles become "+91 98765 43210"; other numbers (landlines with STD
 * code, foreign numbers) are kept as digits, with + if given.
 */
export function cleanPhone(raw) {
  const s = String(raw || "").trim();
  if (!s) return { value: "" };
  if (!/^[+\d][\d\s\-()./]*$/.test(s)) return { error: "Use only digits, spaces, + and -" };
  let digits = s.replace(/\D/g, "");
  if (digits.startsWith("0091") && digits.length === 14) digits = digits.slice(2); // 0091 98765 43210
  if (digits.length === 11 && digits.startsWith("09")) digits = digits.slice(1); // 098765 43210: a mobile with the 0 in front (no city code starts with 09)
  if (digits.length === 13 && digits.startsWith("910") && /^[6-9]/.test(digits.slice(3))) digits = `91${digits.slice(3)}`; // +91 0 98765 43210
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) digits = digits.slice(2);
  // A number starting with 0 may be a mobile or a landline with its STD code
  // (e.g. 079…); both dial fine as typed, so it is kept as it is.
  if (digits.length === 10 && /^[6-9]/.test(digits)) return { value: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` };
  if (digits.length < 8 || digits.length > 15) return { error: "Enter a 10-digit mobile number (or a full landline with its STD code)" };
  return { value: s.startsWith("+") ? `+${digits}` : digits };
}

/**
 * Like cleanPhone, but Hindi (०-९) and Gujarati (૦-૯) digits typed on those keyboards are read as 0-9. Used only by the
 * products-only (lari wala) and admin Deals screens; the rating and offers forms keep using cleanPhone as it was.
 * A number pasted from the phone's contacts may carry invisible marks or "(+91)": those are read too. A mobile with a
 * digit missing is refused, so the customer's Call button never rings someone else.
 */
export function cleanPhoneNative(raw) {
  const s = String(raw || "")
    .replace(/[\u0966-\u096F\u0AE6-\u0AEF]/g, (ch) => String(ch.charCodeAt(0) - (ch.charCodeAt(0) >= 0x0ae6 ? 0x0ae6 : 0x0966)))
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .trim()
    .replace(/^\(\s*(\+?\d+)\s*\)/, "$1");
  const c = cleanPhone(s);
  if (!c.value) return c;
  const d = c.value.replace(/\D/g, "");
  const short = c.value.startsWith("+") ? c.value.startsWith("+91") && !/^\+91 /.test(c.value) && d.length < 12 : d.length === 9 && /^[6-9]/.test(d);
  return short ? { error: "Enter a 10-digit mobile number (or a full landline with its STD code)" } : c;
}

/** "tel:" link for a cleaned number. */
export const telHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, "")}`;

/** WhatsApp chat link for a number (a bare Indian mobile gets +91), with an optional ready-typed message. */
export function waHref(phone, text = "") {
  let d = phoneDigits(phone);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10 && /^[6-9]/.test(d)) d = `91${d}`;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/** Whether a cleaned number is an Indian mobile (so WhatsApp makes sense). */
export const isIndianMobile = (phone) => /^\+91 [6-9]\d{4} \d{5}$/.test(String(phone || ""));

/** Digits only, for searching ("98765" finds "+91 98765 43210"). */
export const phoneDigits = (phone) => String(phone || "").replace(/\D/g, "");
