// The admin's "Download list" file: every shop, one row each, ready for Excel. Pure (no database), so it can be tested.
import { buildXlsx, excelDay } from "./xlsx.js";

/** Same buckets the admin list uses: Paid, Trial, Payment due (a trial or paid period ended) or Paused. */
export function billingState(shop) {
  if (shop.status === "paused") return "Paused";
  if (!shop.live) return "Payment due";
  return shop.status === "active" ? "Paid" : "Trial";
}

export const SHOP_COLUMNS = [
  { header: "No.", width: 6, type: "number" },
  { header: "Shop name", width: 30, type: "text" },
  { header: "Status", width: 13, type: "text" },
  { header: "Plan ends on", width: 14, type: "date" },
  { header: "Days left", width: 10, type: "number" },
  { header: "Monthly price", width: 13, type: "rupees" },
  { header: "Add-ons", width: 30, type: "text" },
  { header: "Nearby Deals (products allowed)", width: 16, type: "number" },
  { header: "Contact person", width: 20, type: "text" },
  { header: "Phone", width: 16, type: "text" },
  { header: "Phone 2", width: 16, type: "text" },
  { header: "Owner name", width: 20, type: "text" },
  { header: "Owner email", width: 30, type: "text" },
  { header: "Rating page link", width: 44, type: "text" },
  { header: "Joined on", width: 14, type: "date" },
  { header: "Ratings (last 30 days)", width: 12, type: "number" },
  { header: "Scans (last 30 days)", width: 12, type: "number" },
  { header: "Google clicks (last 30 days)", width: 14, type: "number" },
  { header: "Unread feedback", width: 11, type: "number" },
  { header: "Google Place ID set", width: 12, type: "text" },
  { header: "Terms agreed", width: 12, type: "text" },
  { header: "Notes", width: 40, type: "text" },
];

/**
 * shops: the admin's shop objects (adminShop() plus `live`, `activity`, `dealsLimit`), newest first.
 * Returns the .xlsx file as a Buffer.
 */
export function shopsWorkbook(shops, { site = "", now = new Date() } = {}) {
  const today = excelDay(now);
  const rows = shops.map((s, i) => {
    const endsAt = s.status === "trial" ? s.trialEndsAt : s.status === "active" ? s.paidUntil : null;
    const end = excelDay(endsAt);
    const state = billingState(s);
    return [
      i + 1,
      s.name,
      state,
      end,
      end != null && (state === "Paid" || state === "Trial") ? end - today : null,
      s.totalPrice,
      [s.offersEnabled && "Offers", ...(s.addonLabels || [])].filter(Boolean).join(", "),
      s.dealsLimit > 0 ? s.dealsLimit : null,
      s.contact?.name,
      s.contact?.phone,
      s.contact?.phone2,
      s.owner?.name,
      s.owner?.email,
      site ? `${site}/r/${s.slug}` : `/r/${s.slug}`,
      excelDay(s.createdAt),
      s.activity?.ratings ?? 0,
      s.activity?.scans ?? 0,
      s.activity?.googleClicks ?? 0,
      s.activity?.unread ?? 0,
      s.googlePlaceId ? "Yes" : "No",
      s.owner ? (s.termsAgreed ? "Yes" : "No") : "",
      s.contact?.notes,
    ];
  });
  return buildXlsx({ sheetName: "Shops", columns: SHOP_COLUMNS, rows });
}
