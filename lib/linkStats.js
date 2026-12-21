import LinkStat from "@/models/LinkStat";

// Where a visitor to a shop's offers page came from. The owner's bio / caption
// links end in ?from=instagram (or facebook, whatsapp).
export const LINK_SOURCES = ["instagram", "facebook", "whatsapp", "card"];
export const SOURCE_LABELS = { instagram: "Instagram", facebook: "Facebook", whatsapp: "WhatsApp", card: "Link card" };

export const cleanSource = (v) => (typeof v === "string" && LINK_SOURCES.includes(v) ? v : null);

/** Today's date in India as "YYYY-MM-DD" (or the date of `d`). */
export const istDay = (d = new Date()) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);

/** Add one to a shop's counter for today. Never throws: counting must not break a visit or a follow. */
export async function bumpLink(shopId, source, field) {
  const s = cleanSource(source);
  if (!s || (field !== "visits" && field !== "signups")) return;
  try {
    await LinkStat.updateOne({ shopId, day: istDay(), source: s }, { $inc: { [field]: 1 } }, { upsert: true });
  } catch (err) {
    console.error("[link-stats]", String(err?.message || err).slice(0, 200));
  }
}

/** Visits and sign-ups per source for the last `days` days. */
export async function linkTotals(shopId, days = 30) {
  const since = istDay(new Date(Date.now() - days * 86400e3));
  const rows = await LinkStat.aggregate([
    { $match: { shopId, day: { $gte: since } } },
    { $group: { _id: "$source", visits: { $sum: "$visits" }, signups: { $sum: "$signups" } } },
  ]);
  const by = Object.fromEntries(rows.map((r) => [r._id, r]));
  return LINK_SOURCES.map((s) => ({ source: s, visits: by[s]?.visits || 0, signups: by[s]?.signups || 0 }));
}
