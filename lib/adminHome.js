import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { DELETE_REMINDER_DAYS, DELETE_WITHIN_DAYS, inactiveSince } from "@/lib/deleteShop";
import { adminShop } from "@/lib/shopInput";
import { getSpikesByShop } from "@/lib/spike";
import { getActivityByShop } from "@/lib/stats";
import { getTermsVersion } from "@/lib/tokenSettings";
import AppSetting from "@/models/AppSetting";
import Shop from "@/models/Shop";
import User from "@/models/User";

// The admin home page lists every shop, with the plan, the owner and the last 30 days. Reading all that on every view got heavier with every
// shop, so the heavy parts are kept for a minute (the owner's own edits are seen after at most that long; the admin's own edits clear it at once).
// A small counter in the database says which "version" of the shop list is current. The admin's own changes raise it, so the list is rebuilt
// at once (on every server instance); anything else (an owner agreeing to the terms, a plan running out) shows within a minute.
const versionNow = async () => {
  await connectDB();
  return (await AppSetting.findById("adminshops").select("shopsVer").lean())?.shopsVer || 0;
};

/** Call after the admin changes a shop (add, edit, delete, new owner) so the list shows it straight away. */
export async function clearAdminShops() {
  await connectDB();
  await AppSetting.updateOne({ _id: "adminshops" }, { $inc: { shopsVer: 1 } }, { upsert: true }).catch(() => {});
}

/** For shops stopped 75+ days ago: the date their data should be deleted by. */
export function deleteReminder(shop) {
  const since = inactiveSince(shop);
  if (!since) return null;
  const days = (Date.now() - new Date(since)) / 864e5;
  return days >= DELETE_REMINDER_DAYS ? new Date(new Date(since).getTime() + DELETE_WITHIN_DAYS * 864e5).toISOString() : null;
}

// Fields the list never reads and that can be long (not loaded at all).
const NOT_NEEDED = "-linkCard -walletChallenge -feedbackReminder -contactNotes -instagramUrl -facebookUrl -dealsLocation -dealsHours -dealsPhoto -dealsLandmark -dealsEntrance -tokenWalletLinkedAt -closingReportAt";

/**
 * One small row per shop with exactly what the list shows, filters or searches on (kept small: the cache holds about 2 MB).
 * Dates stay as text; whether a shop is live is worked out when the page is built, so a trial that just ended shows as ended.
 */
async function loadRows() {
  await connectDB();
  const [docs, termsVersion] = await Promise.all([Shop.find().select(NOT_NEEDED).sort({ createdAt: -1 }).lean(), getTermsVersion()]);
  const owners = await User.find({ _id: { $in: docs.map((s) => s.ownerId).filter(Boolean) } }).select("name email").lean();
  const ownerById = new Map(owners.map((o) => [String(o._id), o]));
  return docs.map((s) => {
    const a = adminShop(s, ownerById.get(String(s.ownerId)), termsVersion);
    return {
      id: a.id,
      name: a.name,
      slug: a.slug,
      status: a.status,
      trialEndsAt: a.trialEndsAt,
      paidUntil: a.paidUntil,
      createdAt: a.createdAt,
      totalPrice: a.totalPrice,
      offersEnabled: a.offersEnabled,
      offersPrice: a.offersPrice,
      addonLabels: a.addonLabels,
      googlePlaceId: a.googlePlaceId ? "1" : "",
      termsAgreed: a.termsAgreed,
      contact: { name: a.contact.name, phone: a.contact.phone, phone2: a.contact.phone2 },
      owner: a.owner ? { name: a.owner.name, email: a.owner.email } : null,
      deleteBy: deleteReminder(s),
    };
  });
}

export async function getAdminShopRows() {
  const v = await versionNow();
  return unstable_cache(loadRows, ["admin-shop-rows-v1", String(v)], { revalidate: 60 })();
}

/** The last 30 days per shop and the Google spikes: two scans of the per-day counts of every shop, kept for a minute and five minutes. */
export const getAdminActivity = unstable_cache(() => getActivityByShop(30), ["admin-activity-v1"], { revalidate: 60 });
export const getAdminSpikes = unstable_cache(() => getSpikesByShop(), ["admin-spikes-v1"], { revalidate: 300 });
