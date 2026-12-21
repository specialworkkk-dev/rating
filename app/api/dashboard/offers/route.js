import { bad, readJson } from "@/lib/http";
import { isShopOfferImage } from "@/lib/imageStore";
import { OFFER_MAX_LENGTH, sendOffer } from "@/lib/offers";
import { cleanSocialUrl } from "@/lib/socialLinks";
import { cleanWheel } from "@/lib/wheelCore";
import { wheelLive } from "@/lib/wheel";
import { requireApiRole } from "@/lib/session";
import Shop from "@/models/Shop";

export const maxDuration = 60;

/** The owner sends an offer to all followers. Body: { text, endsOn?: "YYYY-MM-DD" }. */
export async function POST(req) {
  const { user, error } = await requireApiRole("owner");
  if (error) return error;
  const { text, endsOn, imageUrl, code, linkUrl, wheel: wheelInput } = await readJson(req);
  const t = typeof text === "string" ? text.trim() : "";
  if (t.length < 3) return bad("Write the offer (at least a few words)");
  if (t.length > OFFER_MAX_LENGTH) return bad(`Keep it under ${OFFER_MAX_LENGTH} characters so it fits a notification`);
  let endsAt = null;
  if (endsOn) {
    if (typeof endsOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(endsOn)) return bad("Invalid end date");
    endsAt = new Date(`${endsOn}T23:59:59+05:30`);
    // JavaScript rolls "31 February" over to 3 March instead of failing, so check it is a real calendar date.
    const [y, m, d] = endsOn.split("-").map(Number);
    const real = new Date(Date.UTC(y, m - 1, d));
    if (Number.isNaN(endsAt.getTime()) || real.getUTCFullYear() !== y || real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) return bad("Invalid end date");
    if (endsAt < new Date()) return bad("The end date has already passed");
  }
  const shop = await Shop.findById(user.shopId).lean();
  if (!shop) return bad("Shop not found", 404);
  if (imageUrl && !isShopOfferImage(imageUrl, shop._id)) return bad("Please upload the photo again");
  const c = typeof code === "string" ? code.trim().toUpperCase() : "";
  if (c && !/^[A-Z0-9-]{3,20}$/.test(c)) return bad("The counter code can use letters, numbers and - (3–20 characters)");
  const link = cleanSocialUrl(linkUrl);
  if (link.error) return bad(`Offer link: ${link.error}`);
  // Spin & Win: only for shops that have it switched on, and only on the offers where the owner asks for it.
  let wheel = null;
  if (wheelInput) {
    if (!wheelLive(shop)) return bad("Spin & Win isn’t switched on for your shop", 403);
    const w = cleanWheel(wheelInput);
    if (w.error) return bad(w.error);
    wheel = w.wheel;
  }
  let res;
  try {
    res = await sendOffer(shop, { text: t, endsAt, imageUrl: imageUrl || null, code: c || null, linkUrl: link.value || null, wheel });
  } catch (err) {
    console.error("[offers] send failed:", err?.message || err);
    return Response.json({ error: "Couldn’t send the offer because of a server problem. It wasn’t counted; please try again." }, { status: 500 });
  }
  if (res.error) return bad(res.error, res.limit ? 429 : res.setup ? 503 : 403);
  const o = res.offer;
  return Response.json({ offer: { id: String(o._id), followers: o.followers, sentTo: o.sentTo, removed: o.removed } }, { status: 201 });
}
