// Link fields in Admin show a fixed "https://" in front, so the admin types only
// the rest ("t.me/my_group"). These helpers keep that true on the screen and on the server.

/** What the admin sees in the box: the link without its scheme. */
export const stripScheme = (v) => (typeof v === "string" ? v.trim().replace(/^https?:\/\//i, "") : "");

/** Put https:// in front. http:// is upgraded; other schemes (ftp://, javascript:) are left alone so the checks reject them. */
export function withHttps(v) {
  if (typeof v !== "string") return v;
  const s = v.trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return `https://${s.replace(/^https?:\/\//i, "")}`;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return s; // some other scheme
  return `https://${s}`;
}

/** Only adds https:// when there is no scheme at all (keeps http://localhost for local tests). */
export function addHttpsIfMissing(v) {
  if (typeof v !== "string") return v;
  const s = v.trim();
  if (!s) return "";
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`;
}
