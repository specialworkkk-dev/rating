// Team members ("staff") of the admin area. The super admin (role "admin") can do everything and is the only one who can
// manage the team; a staff member (role "staff") can do only what is ticked for them. Pure, so tests can use it.

/** Every permission a staff member can be given. `risky` ones are shown with a warning. */
export const PERMISSIONS = [
  { key: "shops_view", label: "See shops", hint: "The shop list, each shop’s figures, ratings and alerts. Needed for most other things.", group: "Shops" },
  { key: "shops_edit", label: "Add & edit shops", hint: "Add a shop, change its name, link, logo, Google ID, owner contact and owner login.", group: "Shops" },
  { key: "plan", label: "Plan & payment", hint: "Trial and paid dates, monthly price, pause / resume, premium add-ons.", group: "Shops", risky: true },
  { key: "qr", label: "Rating QR", hint: "The signed QR switch, replacing the QR, and the poster.", group: "Shops" },
  { key: "exports", label: "Download lists", hint: "Excel / CSV of shops and a shop’s ratings (contains phone numbers).", group: "Shops" },
  { key: "delete", label: "Delete shops", hint: "Permanently delete a shop and all its data, and clear unusual-activity flags.", group: "Shops", risky: true },
  { key: "deals", label: "Deals", hint: "Product limits, the products-only link, QR page, location and hiding products.", group: "Deals" },
  { key: "deals_billing", label: "Deals billing", hint: "What each shop owes for products, and its CSV. Also the Boost prices and bookings.", group: "Deals", risky: true },
  { key: "services", label: "Services", hint: "The hosting / database / service plans page, the errors page and the queues.", group: "Business" },
  { key: "token", label: "RBT token", hint: "Token settings and the daily burn.", group: "Business", risky: true },
  { key: "coin", label: "Coin page", hint: "The public coin page, its posts, cards and milestones.", group: "Business" },
  { key: "settings", label: "Settings", hint: "The support phone number and how long raw data is kept.", group: "Business" },
];
export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

/** Ready-made sets, so adding someone takes one tap. */
export const PRESETS = [
  { id: "viewer", label: "Viewer", keys: ["shops_view"] },
  { id: "support", label: "Support", keys: ["shops_view", "shops_edit", "qr"] },
  { id: "sales", label: "Sales & billing", keys: ["shops_view", "shops_edit", "plan", "qr", "exports"] },
  { id: "deals", label: "Deals manager", keys: ["shops_view", "deals", "deals_billing"] },
];

/** Things only the super admin can do, whatever is ticked: the team itself and the database backup. */
export const SUPER_ONLY = ["team", "backup"];

/** Keep only known permission keys, once each, in the list's order. */
export function cleanPermissions(list) {
  const set = new Set(Array.isArray(list) ? list.filter((k) => typeof k === "string") : []);
  return PERMISSION_KEYS.filter((k) => set.has(k));
}

/** Can this user do `perm`? The super admin can do anything; a staff member only what is ticked; anyone else nothing. */
export function can(user, perm) {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.role !== "staff" || user.disabled) return false;
  if (SUPER_ONLY.includes(perm)) return false;
  return Array.isArray(user.permissions) && user.permissions.includes(perm);
}

/** Does the user have at least one of these? */
export const canAny = (user, perms) => perms.some((p) => can(user, p));

export const isTeamMember = (user) => user?.role === "admin" || user?.role === "staff";

/** The admin pages in menu order, each with what it needs. */
export const ADMIN_SECTIONS = [
  { href: "/app/admin", label: "Shops", any: ["shops_view"], activeFor: ["/app/admin/shops"], exact: true },
  { href: "/app/admin/deals", label: "Deals", any: ["deals", "deals_billing"] },
  { href: "/app/admin/services", label: "Services", any: ["services"], activeFor: ["/app/admin/errors", "/app/admin/queues"] },
  { href: "/app/admin/token", label: "RBT", any: ["token", "coin"], activeFor: ["/app/admin/coin"] },
  { href: "/app/admin/team", label: "Team", any: ["team"] },
];

/** The first admin page this user may open (where to send them when the page they asked for isn't theirs). */
export function firstAllowedPage(user) {
  const s = ADMIN_SECTIONS.find((x) => canAny(user, x.any));
  if (!s) return "/app/admin/password";
  if (s.href === "/app/admin/token" && !can(user, "token") && can(user, "coin")) return "/app/admin/coin";
  if (s.href === "/app/admin/deals" && !can(user, "deals") && can(user, "deals_billing")) return "/app/admin/deals/billing";
  return s.href;
}

// Which changes to a shop (PATCH) belong to which permission. Contact and identity fields are "shops_edit";
// everything else (status, dates, prices, add-ons, packs, switches) is "plan".
const SHOP_EDIT_FIELDS = new Set(["name", "slug", "googlePlaceId", "logoUrl", "alertEmail", "contactName", "contactPhone", "contactPhone2", "publicPhone", "contactNotes"]);

/** A copy of a shop body with only the identity / contact fields (what "Add & edit shops" alone may set; the rest needs "Plan & payment"). */
export function shopEditFieldsOnly(body) {
  const out = {};
  for (const [k, v] of Object.entries(body && typeof body === "object" ? body : {})) if (SHOP_EDIT_FIELDS.has(k)) out[k] = v;
  return out;
}

/** The permissions needed to apply this shop PATCH body. */
export function shopPatchNeeds(body) {
  const need = new Set();
  if (body && body.action === "extendPaid") need.add("plan");
  for (const k of Object.keys(body && typeof body === "object" ? body : {})) {
    if (k === "action") continue;
    need.add(SHOP_EDIT_FIELDS.has(k) ? "shops_edit" : "plan");
  }
  if (need.size === 0) need.add("shops_edit");
  return [...need];
}

/** The tabs of a shop's page, and what each needs. */
export const SHOP_TAB_PERMS = { overview: "shops_view", plan: "plan", owner: "shops_edit", qr: "qr", lari: "deals", danger: "delete" };
