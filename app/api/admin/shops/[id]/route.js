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
import { deleteLogo } from "@/lib/imageStore";
import { backUpdate } from "@/lib/feeCore";
import { offUpdate } from "@/lib/offDaysCore";
import { closingMoney } from "@/lib/shopMoney";
import Shop from "@/models/Shop";
import User from "@/models/User";

const REPORT_VALID_MS = 12 * 3_600_000; // a report made in the last 12 hours unlocks the delete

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
  const before = shop.toObject(); // to write down the days the shop was off, and to drop a logo that was replaced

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
    const off = offUpdate(before, { ...before, ...paid, pausedAt: undefined });
    const back = backUpdate(before); // (a monthly price: the days it was hidden are not lost)
    const done = await Shop.updateOne({ _id: id, paidUntil: shop.paidUntil ?? null }, { $set: { ...paid, ...off.set, ...back.set }, $unset: { pausedAt: "", ...back.unset }, ...off.push });
    if (!done.matchedCount) return changed();
    shop.set({ ...paid, pausedAt: undefined });
  } else {
    const parsed = parseShopInput(body, { partial: true });
    if (parsed.error) return bad(parsed.error);
    if (parsed.data.status === "paused" && shop.status !== "paused") shop.pausedFrom = shop.status; // "Resume" goes back to it
    shop.set(parsed.data);
    if (["status", "paidUntil", "trialEndsAt"].some((k) => shop.isModified(k))) {
      const after = shop.toObject();
      if (shop.isModified("status")) after.pausedAt = after.status === "paused" ? new Date() : undefined; // (as the model does when it saves)
      const { set, push } = offUpdate(before, after);
      if (before.status === "paused" && after.status !== "paused") {
        const back = backUpdate(before); // (a monthly price: the days it was hidden are not lost)
        shop.set(back.set);
        if (back.unset.dealsStop === "") shop.dealsStop = undefined;
      }
      shop.set(set);
      if (push.$push) shop.offDays = [...(before.offDays || []), push.$push.offDays];
    }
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
  if (before.logoUrl && before.logoUrl !== shop.logoUrl) await deleteLogo(before.logoUrl, shop._id).catch(() => {}); // the old picture is not used any more
  if (shop.dealsLimit > 0) clearNearbyCache(); // Nearby Deals too: a shop that was paused, renamed or whose plan changed

  const owner = shop.ownerId ? await User.findById(shop.ownerId).select("name email").lean() : null;
  await clearAdminShops();
  return Response.json({ shop: adminShop(shop.toObject(), owner, await getTermsVersion()) });
}

/** Permanently delete a shop and all its data. Body: { confirm: "<the shop's link name>", refundSeen: <the money back for its running boosts, as the admin was shown> }. */
export async function DELETE(req, { params }) {
  const { error } = await requireApiPerm("delete");
  if (error) return error;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const shop = await Shop.findById(id).select("slug closingReportAt").lean();
  if (!shop) return bad("Shop not found", 404);

  const { confirm, withoutReport, refundSeen } = await readJson(req);
  // Deleting is for good, so the closing report (ratings analysis, feedback, offers, deals, plan) must be downloaded first.
  const fresh = shop.closingReportAt && Date.now() - new Date(shop.closingReportAt).getTime() < REPORT_VALID_MS;
  if (!fresh && withoutReport !== true) return Response.json({ error: "Download the closing report first. It is the only copy once the shop is deleted.", code: "need_report" }, { status: 409 });
  if (typeof confirm !== "string" || confirm.trim().toLowerCase() !== shop.slug) {
    return bad(`Type the shop’s link name (${shop.slug}) to confirm`);
  }

  // A paid boost still to run: the admin must have seen what goes back to the shop, as it is today.
  const money = await closingMoney(id);
  if (money?.refund > 0 && refundSeen !== money.refund) return Response.json({ error: `This shop has a paid boost still to run. Give back ₹${money.refund.toLocaleString("en-IN")} first, then confirm it.`, code: "refund", money }, { status: 409 });

  const result = await deleteShopAndData(id);
  if (!result) return bad("Shop not found", 404);
  await clearAdminShops();
  return Response.json(result);
}
