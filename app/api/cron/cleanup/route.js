import { timingSafeEqual } from "node:crypto";
import { cleanupAll } from "@/lib/cleanup";
import { connectDB } from "@/lib/db";
import { getRawKeepMonths } from "@/lib/dataSettings";
import { runDailyBurns } from "@/lib/token";
import { refreshAllDiscounts } from "@/lib/holdDiscount";
import { keepReactions } from "@/lib/dealReactions";
import { keepOffDays } from "@/lib/dealsBilling";
import { ensureIndexes } from "@/lib/ensureIndexes";
import { deleteUnusedOfferPhotos } from "@/lib/imageStore";
import { closeVisitDays, deleteClosedVisits } from "@/lib/visits";
import { istDay } from "@/lib/linkStats";
import LinkStat from "@/models/LinkStat";
import AdCampaign from "@/models/AdCampaign";
import Boost from "@/models/Boost";
import Deal from "@/models/Deal";
import Offer from "@/models/Offer";
import Shop from "@/models/Shop";

// Runs once a day from Vercel Cron (see vercel.json). Deletes raw records
// older than the admin's setting (2 or 3 months, Admin → Services); the
// owner's numbers do not change.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

function authorized(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // never runs until a secret is set
  const got = Buffer.from(req.headers.get("authorization") || "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req) {
  if (!authorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  await connectDB();
  const started = Date.now();
  // The RBT burn comes FIRST: it is the part that must not be cut off by the time limit (the clean-up
  // below is best effort and simply carries on the next night). Does nothing until the token is set up.
  let tokenBurn;
  try {
    tokenBurn = await runDailyBurns();
  } catch (err) {
    tokenBurn = { status: "error", error: String(err?.message || err).slice(0, 300) };
  }
  console.log("[token-burn]", JSON.stringify(tokenBurn));
  // Nearby Deals: the days before yesterday are over, so their number of customers is written down (the one-per-phone records go at the end of this job).
  let visits;
  try {
    visits = { days: await closeVisitDays() };
  } catch (err) {
    visits = { error: String(err?.message || err).slice(0, 200) };
  }
  // The day a shop was switched off, for shops from before it was kept.
  let offDays;
  try {
    offDays = await keepOffDays();
  } catch (err) {
    offDays = { error: String(err?.message || err).slice(0, 200) };
  }
  console.log("[off-days]", JSON.stringify(offDays));
  // Likes and "Remind me" of products that were kept longer: before the database deletes them by their old date.
  let reactions;
  try {
    reactions = await keepReactions();
  } catch (err) {
    reactions = { error: String(err?.message || err).slice(0, 200) };
  }
  console.log("[reactions]", JSON.stringify(reactions));
  const result = await cleanupAll({ months: await getRawKeepMonths(), budgetMs: Math.max(0, Math.min(35_000, 48_000 - (Date.now() - started))) });
  console.log("[cleanup]", JSON.stringify(result));
  // Re-check every linked wallet's RBT balance for the owners' hold discount.
  let holdDiscount;
  try {
    holdDiscount = await refreshAllDiscounts();
  } catch (err) {
    holdDiscount = { status: "error", error: String(err?.message || err).slice(0, 300) };
  }
  console.log("[hold-discount]", JSON.stringify(holdDiscount));
  // Instagram / Facebook link counters older than about 13 months.
  let linkStats;
  try {
    linkStats = { removed: (await LinkStat.deleteMany({ day: { $lt: istDay(new Date(Date.now() - 400 * 86400e3)) } })).deletedCount };
  } catch (err) {
    linkStats = { error: String(err?.message || err).slice(0, 200) };
  }
  console.log("[link-stats]", JSON.stringify(linkStats));
  // Offer photos uploaded but never sent (removed or abandoned), older than a day.
  let photos;
  try {
    const used = await Offer.distinct("imageUrl", { imageUrl: { $exists: true } });
    photos = await deleteUnusedOfferPhotos(new Set(used));
  } catch (err) {
    photos = { error: String(err?.message || err).slice(0, 200) };
  }
  console.log("[offer-photos]", JSON.stringify(photos));
  // Nearby Deals product photos whose product is gone (removed, or deleted a month after it ended).
  let dealPhotos;
  try {
    const used = await Deal.distinct("imageUrl", { imageUrl: { $exists: true } });
    dealPhotos = await deleteUnusedOfferPhotos(new Set(used), 24 * 3_600_000, "deals/");
  } catch (err) {
    dealPhotos = { error: String(err?.message || err).slice(0, 200) };
  }
  console.log("[deal-photos]", JSON.stringify(dealPhotos));
  // Shop-front photos that no shop uses any more (an upload that was replaced or whose shop was deleted).
  let shopPhotos;
  try {
    const used = [...(await Shop.distinct("dealsPhoto", { dealsPhoto: { $exists: true } })), ...(await Shop.distinct("dealsEntrance", { dealsEntrance: { $exists: true } }))]; // the entrance photos live in the same folder
    shopPhotos = await deleteUnusedOfferPhotos(new Set(used), 24 * 3_600_000, "shopfront/");
  } catch (err) {
    shopPhotos = { error: String(err?.message || err).slice(0, 200) };
  }
  console.log("[shop-photos]", JSON.stringify(shopPhotos));
  // Banner pictures that no campaign uses (uploaded but never saved, or replaced).
  let adPhotos;
  try {
    const used = new Set();
    for (const f of ["image", "imageHi", "imageGu"]) for (const u of await AdCampaign.distinct(f, { [f]: { $exists: true } })) used.add(u);
    for (const u of await Boost.distinct("image", { image: { $exists: true }, status: { $in: ["requested", "approved", "paid"] } })) used.add(u); // pictures of bookings still waiting or running
    adPhotos = await deleteUnusedOfferPhotos(used, 24 * 3_600_000, "ads/");
  } catch (err) {
    adPhotos = { error: String(err?.message || err).slice(0, 200) };
  }
  console.log("[ad-photos]", JSON.stringify(adPhotos));
  // Last, and best effort: any database index a release added gets built (the servers no longer check this on every start).
  let indexes;
  try {
    indexes = await ensureIndexes();
  } catch (err) {
    indexes = { error: String(err?.message || err).slice(0, 200) };
  }
  console.log("[indexes]", JSON.stringify(indexes));
  // With the time that is left (a busy day has very many): what isn't deleted now goes the next night, or by itself after a month.
  try {
    visits.deleted = await deleteClosedVisits({ budgetMs: Math.max(0, Math.min(30_000, 50_000 - (Date.now() - started))) });
  } catch (err) {
    visits.deleteError = String(err?.message || err).slice(0, 200);
  }
  console.log("[visits]", JSON.stringify(visits));
  // Steps that failed also go to Admin → Services → Errors (a line that starts with "[cleanup]" is kept there).
  const steps = { tokenBurn, visits, offDays, reactions, holdDiscount, linkStats, photos, dealPhotos, shopPhotos, adPhotos, indexes };
  for (const [step, r] of Object.entries(steps)) for (const e of [r?.error, r?.deleteError, ...Object.entries(r?.failed && typeof r.failed === "object" ? r.failed : {}).map(([k, v]) => `${k}: ${v}`)]) if (e) console.error(`[cleanup] nightly job, step ${step}:`, e);
  return Response.json({ ...result, tokenBurn, holdDiscount, photos, dealPhotos, shopPhotos, linkStats, reactions, offDays, indexes, visits });
}
