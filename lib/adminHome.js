import { unstable_cache } from "next/cache";
import { shopsView } from "@/lib/adminShopsCore";
import { connectDB } from "@/lib/db";
import { DELETE_REMINDER_DAYS, DELETE_WITHIN_DAYS, inactiveSince, unpaidSince } from "@/lib/deleteShop";
import { totalPrice } from "@/lib/pricing";
import { isShopActive } from "@/lib/shop";
import { adminShop } from "@/lib/shopInput";
import { getSpikesByShop } from "@/lib/spike";
import { getActivityByShop, getActivityOf, getBurstCountsByShop } from "@/lib/stats";
import { getTermsVersion } from "@/lib/tokenSettings";
import AppSetting from "@/models/AppSetting";
import Shop from "@/models/Shop";
import User from "@/models/User";

// The admin home page: the counts and the "needs attention" box are about every shop, the list shows one page of them. So one small row per shop
// (name, dates, price, phone) is read and kept in this server's memory for a minute, and only the shops on the open page are read in full.
// (An owner's own edits show in the counts and the search after at most a minute; the admin's own edits at once.)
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

// What one small row needs: the plan and its dates, everything the monthly price is made of (lib/pricing.js, lib/addons.js), and what the search looks at.
const SMALL = "name slug ownerId status trialEndsAt paidUntil pausedAt pausedFrom dealsFee dealsDue updatedAt createdAt monthlyPrice tokenDiscountPct offersEnabled offersPrice shopPageEnabled shopPagePrice wheelEnabled wheelPrice packs packsPrice contactName contactPhone contactPhone2";
const KEEP_MS = 60_000;

/** Every shop as one small row, newest first. */
async function loadRows() {
  const docs = await Shop.find().select(SMALL).lean();
  const at = (s) => (s.createdAt ? new Date(s.createdAt).getTime() : 0);
  docs.sort((a, b) => at(b) - at(a) || (String(a._id) < String(b._id) ? 1 : -1)); // (the shop's id settles equal times, so no shop is on two pages)
  return docs.map((s) => ({
    id: String(s._id),
    name: s.name,
    slug: s.slug,
    ownerId: s.ownerId ? String(s.ownerId) : "",
    status: s.status,
    trialEndsAt: s.trialEndsAt || null,
    paidUntil: s.paidUntil || null,
    totalPrice: totalPrice(s),
    contactName: s.contactName || "",
    phone: s.contactPhone || "",
    phone2: s.contactPhone2 || "",
    deleteBy: deleteReminder(s),
    unpaidSince: unpaidSince(s),
  }));
}

/** The owners by user id, for the search. */
async function loadOwners(ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 5000) for (const u of await User.find({ _id: { $in: ids.slice(i, i + 5000) } }).select("name email").lean()) out.set(String(u._id), u);
  return out;
}

/** What `make(key)` gives, kept in memory for a minute (or until `key` changes); a failure is not kept. */
function keeper(make) {
  let kept = null;
  return (key = "") => {
    if (!kept || kept.key !== key || Date.now() - kept.at > KEEP_MS) {
      const mine = { key, at: Date.now(), data: make(key) };
      kept = mine;
      mine.data.catch(() => kept === mine && (kept = null));
    }
    return kept.data;
  };
}
const smallRows = keeper(loadRows);
const ownersOf = keeper(async (v) => loadOwners([...new Set((await smallRows(v)).map((s) => s.ownerId).filter(Boolean))]));
const allActivity = keeper(() => getActivityByShop(30));

const getAdminSpikes = unstable_cache(() => getSpikesByShop(), ["admin-spikes-v1"], { revalidate: 300 });

/** Everything the Shops page shows for `view` (lib/adminShopsCore.js readView): the counts over all shops, and the shops of the open page in full. */
export async function adminShopsPage(view) {
  const v = await versionNow();
  const now = new Date();
  const [rows, owners, activity, bursts, spikes, termsVersion] = await Promise.all([
    smallRows(v),
    view.q ? ownersOf(v) : undefined,
    view.sort === "activity" ? allActivity() : undefined, // the order needs every shop's ratings; the numbers shown are then the same ones
    getBurstCountsByShop(),
    getAdminSpikes(),
    getTermsVersion(),
  ]);
  const { ids, ...out } = shopsView({ rows, view, owners, activity, bursts, spikes, now });
  const [docs, own] = await Promise.all([Shop.find({ _id: { $in: ids } }).select(NOT_NEEDED).lean(), activity || getActivityOf(ids, 30)]);
  const ownerById = await loadOwners(docs.map((s) => s.ownerId).filter(Boolean));
  const byId = new Map(docs.map((s) => [String(s._id), s]));
  const shops = ids
    .filter((id) => byId.has(id)) // (deleted a moment ago)
    .map((id) => {
      const s = byId.get(id);
      return {
        ...adminShop(s, ownerById.get(String(s.ownerId)), termsVersion),
        live: isShopActive(s, now),
        deleteBy: deleteReminder(s),
        unpaidSince: unpaidSince(s),
        activity: own[id] || { scans: 0, ratings: 0, googleClicks: 0, unread: 0 },
        bursts: bursts[id] || 0,
        spike: spikes[id] || null,
      };
    });
  return { ...out, shops };
}
