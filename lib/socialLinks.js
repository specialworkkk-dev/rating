// Instagram / Facebook links owners add to their offers. Only those sites are
// allowed (so nobody can slip a random link into a customer's offer), and only
// https. Safe in the browser.

const HOSTS = {
  instagram: ["instagram.com", "instagr.am"],
  facebook: ["facebook.com", "fb.com", "fb.me", "fb.watch"],
};

/** "instagram" | "facebook" for a host such as "www.instagram.com", else null. */
export function socialKind(host) {
  const h = String(host || "").toLowerCase().replace(/^(www|m|web|l|mobile)\./, "");
  for (const [kind, list] of Object.entries(HOSTS)) if (list.includes(h)) return kind;
  return null;
}

/**
 * Tidy a typed link. `only` limits it to one site ("instagram" | "facebook").
 * Accepts "https://instagram.com/shop", "instagram.com/shop" and, for Instagram,
 * "@shop". Returns { value } (a clean https link, "" when empty) or { error }.
 */
export function cleanSocialUrl(raw, only) {
  let s = String(raw || "").trim();
  if (!s) return { value: "" };
  if (s.length > 300) return { error: "That link is too long" };
  if (only === "instagram" && /^@?[A-Za-z0-9._]{1,30}$/.test(s)) s = `instagram.com/${s.replace(/^@/, "")}`;
  if (/\s/.test(s)) return { error: "A link can’t contain spaces" };
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  let u;
  try {
    u = new URL(s);
  } catch {
    return { error: "That doesn’t look like a link" };
  }
  const kind = socialKind(u.hostname);
  if (!kind || (only && kind !== only)) {
    return { error: only ? `Paste your ${only === "instagram" ? "Instagram" : "Facebook"} link` : "Only Instagram and Facebook links are allowed" };
  }
  if (u.username || u.password || u.port) return { error: "That link isn’t valid" };
  // Keep the path; drop tracking (?igsh=…) and #fragments. Facebook's
  // profile.php / permalink.php / story.php need their ?id= to work.
  let out = `https://${u.hostname.toLowerCase()}${u.pathname.replace(/\/+$/, "")}`;
  if (/(profile|permalink|story)\.php$/.test(u.pathname)) {
    const keep = new URLSearchParams();
    for (const k of ["id", "story_fbid"]) if (/^\d{1,30}$/.test(u.searchParams.get(k) || "")) keep.set(k, u.searchParams.get(k));
    if (keep.size) out += `?${keep}`;
  }
  if (new URL(out).pathname === "/" || new URL(out).pathname === "") return { error: "Paste the link to your page or post, not just the website" };
  return { value: out };
}

/** Button text for a link, by site. */
export const socialLabel = (url, post = false) => {
  let kind = null;
  try {
    kind = socialKind(new URL(url).hostname);
  } catch {}
  if (kind === "instagram") return post ? "📸 See this on Instagram" : "📸 Follow us on Instagram";
  if (kind === "facebook") return post ? "👍 See this on Facebook" : "👍 Follow us on Facebook";
  return "🔗 Open link";
};
