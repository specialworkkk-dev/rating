import mongoose from "mongoose";
import { followShopRename } from "@/lib/boost";
import { clearNearbyCache } from "@/lib/deals";
import { bad, readJson } from "@/lib/http";
import { can, shopPatchNeeds } from "@/lib/permissions";
import { requireApiPerm } from "@/lib/session";
import { clearShopCache } from "@/lib/shopCache";
import { clearAdminShops } from "@/lib/adminHome";
import { deleteShopAndData } from "@/lib/deleteShop";
import { adminShop, paidUntilAfter, parseShopInput } from "@/lib/shopInput";
import { getTermsVersion } from "@/lib/tokenSettings";
import Shop from "@/models/Shop";

const REPORT_VALID_MS = 12 * 3_600_000; // a report made in the last 12 hours unlocks the delete
import User from "@/models/User";

export async function PATCH(req, { params }) {
  const { user, error } = await requireApiPerm("shops_edit", "plan");
  if (error) return error;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const shop = await Shop.findById(id);
  if (!shop) return bad("Shop not found", 404);

  const body = await readJson(req);
  // A team member may change only what they have the permission for: contact and identity need "shops_edit",
  // anything about plan, payment, prices or add-ons needs "plan".
  if (!shopPatchNeeds(body).every((perm) => can(user, perm))) return Response.json({ error: "You don’t have permission to change that." }, { status: 403 });
  const oldSlug = shop.slug;
  const oldName = shop.name;

  // Shortcut for "customer paid": activate and extend from today or the
  // current paid-until date, whichever is later.
  if (body.action === "extendPaid") {
    const months = Number(body.months) || 1;
    if (!Number.isInteger(months) || months < 1 || months > 24) return bad("months must be 1–24");
    const changed = () => bad("This shop’s paid date has just changed. Refresh the page.", 409);
    // `seen`: the date the admin was looking at, so a second press (or a second admin) can't add the months twice.
    if (body.seen !== undefined && body.seen !== (shop.paidUntil ? shop.paidUntil.toISOString() : null)) return changed();
    const from = shop.paidUntil && shop.paidUntil > new Date() ? shop.paidUntil : new Date();
    const paid = { status: "active", paidUntil: paidUntilAfter(from, months) };
    const done = await Shop.updateOne({ _id: id, paidUntil: shop.paidUntil ?? null }, { $set: paid, $unset: { pausedAt: "" } });
    if (!done.matchedCount) return changed();
    shop.set({ ...paid, pausedAt: undefined });
  } else {
    const parsed = parseShopInput(body, { partial: true });
    if (parsed.error) return bad(parsed.error);
    if (parsed.data.status === "paused" && shop.status !== "paused") shop.pausedFrom = shop.status; // "Resume" goes back to it
    shop.set(parsed.data);
  }

  try {
    if (body.action !== "extendPaid") await shop.save(); // (a payment was already written above)
  } catch (err) {
    if (err?.code === 11000) return bad("That link name is already taken", 409);
    throw err;
  }

  // Customers' rating page must reflect the change right away (both links if renamed).
  clearShopCache(oldSlug, shop.slug);
  if (oldSlug !== shop.slug || oldName !== shop.name) await followShopRename(shop, oldSlug).catch((err) => console.error("[boost] rename sync failed:", err?.message)); // paid boosts follow the shop's new name
  if (shop.dealsLimit > 0) clearNearbyCache(); // Nearby Deals too: a shop that was paused, renamed or whose plan changed

  const owner = shop.ownerId ? await User.findById(shop.ownerId).select("name email").lean() : null;
  await clearAdminShops();
  return Response.json({ shop: adminShop(shop.toObject(), owner, await getTermsVersion()) });
}

/** Permanently delete a shop and all its data. Body: { confirm: "<the shop's link name>" }. */
export async function DELETE(req, { params }) {
  const { error } = await requireApiPerm("delete");
  if (error) return error;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const shop = await Shop.findById(id).select("slug closingReportAt").lean();
  if (!shop) return bad("Shop not found", 404);

  const { confirm, withoutReport } = await readJson(req);
  // Deleting is for good, so the closing report (ratings analysis, feedback, offers, deals, plan) must be downloaded first.
  const fresh = shop.closingReportAt && Date.now() - new Date(shop.closingReportAt).getTime() < REPORT_VALID_MS;
  if (!fresh && withoutReport !== true) return Response.json({ error: "Download the closing report first. It is the only copy once the shop is deleted.", code: "need_report" }, { status: 409 });
  if (typeof confirm !== "string" || confirm.trim().toLowerCase() !== shop.slug) {
    return bad(`Type the shop’s link name (${shop.slug}) to confirm`);
  }

  const result = await deleteShopAndData(id);
  await clearAdminShops();
  return Response.json(result);
}
