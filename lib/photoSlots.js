// Product-photo slots, database side (rules are in photoSlotsCore.js). A shop's stored photos are the distinct pictures on its products,
// live or ended but not yet cleared, because those files still take space. Counted live from the products, so deleting one frees its slot at once.
import { connectDB } from "@/lib/db";
import { getDealsSettings } from "@/lib/dealsSettings";
import { slotRules } from "@/lib/photoSlotsCore";
import Deal from "@/models/Deal";
import Shop from "@/models/Shop";

/** [{ url, name }] the shop's stored product photos, newest first, one per picture (with the name of the newest product that uses it). */
export async function shopPhotoBank(shopId) {
  await connectDB();
  const rows = await Deal.find({ shopId, imageUrl: { $type: "string", $ne: "" } }).sort({ createdAt: -1 }).select("imageUrl name").limit(500).lean();
  const seen = new Set();
  const out = [];
  for (const d of rows) {
    if (seen.has(d.imageUrl)) continue;
    seen.add(d.imageUrl);
    out.push({ url: d.imageUrl, name: d.name });
  }
  return out;
}

/** { on, limit, bank } for a shop. `shop` needs _id (and dealsPhotoSlots if it was loaded). */
export async function photoSlotsOf(shop, settings = null) {
  const s = settings || (await getDealsSettings());
  if (!s.slotsOn) return { ...slotRules(shop.dealsPhotoSlots ?? null, s), bank: [] }; // off: nothing else is read
  const own = shop.dealsPhotoSlots !== undefined ? shop : await Shop.findById(shop._id).select("dealsPhotoSlots").lean();
  return { ...slotRules(own?.dealsPhotoSlots ?? null, s), bank: await shopPhotoBank(shop._id) };
}

/** What the owner's screen needs: { on, limit, photos } (the bank only while slots are on). */
export const slotsView = (r) => ({ on: r.on, limit: r.limit, photos: r.on ? r.bank : [] });
