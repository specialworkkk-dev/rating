import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { ACCENTS, defaultHours, LIMITS, newId } from "@/lib/shopPageCore";
import Offer from "@/models/Offer";
import ShopPage from "@/models/ShopPage";

export const shopPageTag = (slug) => `shoppage:${String(slug).toLowerCase()}`;
export const SHOP_PAGE_SECONDS = 300;

const str = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const time = (v, fallback) => (typeof v === "string" && /^([01]?\d|2[0-3]):[0-5]\d$/.test(v) ? v.padStart(5, "0") : fallback);

/** Clean whatever the editor sent into the exact shape we store. Never trusts the browser. */
export function cleanShopPage(input) {
  const b = input && typeof input === "object" ? input : {};
  const base = defaultHours();
  const hours = base.map((d, i) => {
    const h = Array.isArray(b.hours) ? b.hours[i] : null;
    return { open: time(h?.open, d.open), close: time(h?.close, d.close), closed: Boolean(h?.closed) };
  });
  let itemCount = 0;
  const seen = new Set();
  const uid = (v) => {
    let id = typeof v === "string" && /^[a-z0-9]{6,12}$/.test(v) && !seen.has(v) ? v : newId();
    while (seen.has(id)) id = newId();
    seen.add(id);
    return id;
  };
  const sections = [];
  for (const s of (Array.isArray(b.sections) ? b.sections : []).slice(0, LIMITS.sections)) {
    const items = [];
    for (const it of (Array.isArray(s?.items) ? s.items : []).slice(0, LIMITS.items)) {
      if (itemCount >= LIMITS.items) break;
      const name = str(it?.name, LIMITS.name);
      if (!name) continue;
      itemCount++;
      items.push({
        id: uid(it?.id),
        name,
        price: str(it?.price, LIMITS.price),
        desc: str(it?.desc, LIMITS.desc),
        veg: it?.veg === "veg" || it?.veg === "nonveg" ? it.veg : "",
        soldOutOn: typeof it?.soldOutOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(it.soldOutOn) ? it.soldOutOn : "",
      });
    }
    sections.push({ id: uid(s?.id), name: str(s?.name, LIMITS.name) || "Menu", items });
  }
  return {
    published: Boolean(b.published),
    menuPublished: Boolean(b.menuPublished),
    tagline: str(b.tagline, LIMITS.tagline),
    about: typeof b.about === "string" ? b.about.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, LIMITS.about) : "",
    address: str(b.address, LIMITS.address),
    accent: Object.hasOwn(ACCENTS, b.accent) ? b.accent : "amber",
    showWhatsApp: b.showWhatsApp !== false,
    hours,
    sections,
  };
}

/** The saved page in plain JSON form (defaults filled in), for the editor. */
export function plainShopPage(doc) {
  const d = doc ? JSON.parse(JSON.stringify(doc)) : {};
  return cleanShopPage({ ...d, published: Boolean(d.published), menuPublished: Boolean(d.menuPublished) });
}

/** What the customer pages show: the page plus the shop's current offers. Cached for a few minutes. */
export function getShopPageData(slug, shopId) {
  const key = String(slug).toLowerCase();
  return unstable_cache(
    async () => {
      await connectDB();
      const [doc, offers] = await Promise.all([
        ShopPage.findOne({ shopId }).lean(),
        Offer.find({ shopId, $or: [{ endsAt: null }, { endsAt: { $gt: new Date() } }] })
          .sort({ sentAt: -1 })
          .limit(3)
          .select("text endsAt imageUrl code")
          .lean(),
      ]);
      return {
        page: doc ? plainShopPage(doc) : null,
        offers: offers.map((o) => ({ id: String(o._id), text: o.text, endsAt: o.endsAt ? o.endsAt.toISOString() : null, imageUrl: o.imageUrl || null, code: o.code || null })),
      };
    },
    ["shop-page-v1", key, String(shopId)],
    { tags: [shopPageTag(key)], revalidate: SHOP_PAGE_SECONDS }
  )();
}

/** After the owner saves: customers get the new version on their next visit. */
export function refreshShopPage(slug) {
  const s = String(slug).toLowerCase();
  revalidateTag(shopPageTag(s), { expire: 0 });
  revalidatePath(`/r/${s}/shop`);
  revalidatePath(`/r/${s}/menu`);
}
