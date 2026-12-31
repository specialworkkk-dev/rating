import mongoose from "mongoose";
import { adDays, isAdImage } from "@/lib/ads";
import { cleanAd } from "@/lib/adsCore";
import { pressSwitch } from "@/lib/offDaysCore";
import { connectDB } from "@/lib/db";
import { clearNearbyCache } from "@/lib/deals";
import { bad, readJson } from "@/lib/http";
import { deleteImage } from "@/lib/imageStore";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiPerm } from "@/lib/session";
import AdCampaign from "@/models/AdCampaign";
import AdStat from "@/models/AdStat";
import Shop from "@/models/Shop";

export const dynamic = "force-dynamic";

const IMAGES = ["image", "imageHi", "imageGu"];

async function guard() {
  const r = await requireApiPerm("deals");
  if (r.error) return r;
  const rl = await rateLimit(`adsedit:${r.user.email}`, { limit: 120, windowMs: HOUR, failClosed: true });
  return rl.ok ? r : { error: tooMany(rl.retryAfter) };
}

/** One campaign's days, newest first (up to 60). */
export async function GET(_req, { params }) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid campaign");
  return Response.json({ days: (await adDays(id)).slice(0, 60) }, { headers: { "cache-control": "no-store" } });
}

/** Change a campaign. A full body (see cleanAd) replaces its details; { paused }, { paid } or { order } alone change just that. */
export async function PUT(req, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid campaign");
  const body = await readJson(req);
  await connectDB();
  const before = await AdCampaign.findById(id).lean();
  if (!before) return bad("Campaign not found", 404);

  const keys = Object.keys(body);
  const quick = keys.length > 0 && keys.every((k) => ["paused", "paid", "order"].includes(k));
  if (quick) {
    const set = {};
    if ("paused" in body) set.paused = body.paused === true;
    if ("paid" in body) set.paid = body.paid === true;
    if ("order" in body) {
      const n = Number(body.order);
      if (!Number.isFinite(n) || Math.abs(n) > 1e6) return bad("Invalid order");
      set.order = Math.round(n);
    }
    // A banner a shop paid for: the days it is paused are written down, so they can be given back.
    if (before.boostId && ("paused" in set || before.paused)) set.pauses = pressSwitch(before.pauses, before.paused, before.updatedAt, "paused" in set ? set.paused : before.paused);
    await AdCampaign.updateOne({ _id: id }, { $set: set });
    clearNearbyCache();
    return Response.json({ ok: true });
  }

  if (before.boostId) return bad("This banner was bought through Boost, so its dates, picture and place are kept by the booking. Change or cancel it in Deals → Boost. (You can still pause it here.)", 409);
  const r = cleanAd(body, { isImage: isAdImage });
  if (r.error) return bad(r.error);
  // (a campaign whose shop has since been removed can still be edited, as long as the address isn't changed to another unknown one)
  if (r.data.target.kind === "shop" && r.data.target.value !== before.target?.value && !(await Shop.exists({ slug: r.data.target.value }))) return bad("No shop has that address name. Copy the last part of the shop’s link.");
  const set = { ...r.data };
  const unset = {};
  // Not sent = not changed by this edit.
  for (const k of ["paused", "paid"]) if (body[k] === undefined) delete set[k];
  // The target is written field by field (a whole-object write next to a field-level change would clash in MongoDB).
  const { kind, value, text } = set.target;
  delete set.target;
  set["target.kind"] = kind;
  set["target.value"] = value;
  if (text) set["target.text"] = text;
  else unset["target.text"] = "";
  for (const k of ["imageHi", "imageGu"]) if (!set[k]) { delete set[k]; unset[k] = ""; }
  if (!set.area) { delete set.area; unset.area = ""; }
  if (set.price == null) { delete set.price; unset.price = ""; }
  await AdCampaign.updateOne({ _id: id }, Object.keys(unset).length ? { $set: set, $unset: unset } : { $set: set });
  clearNearbyCache();
  // A picture that was swapped out is no longer used anywhere: delete it (best effort).
  const now = new Set(IMAGES.map((k) => set[k]).filter(Boolean));
  for (const k of IMAGES) if (before[k] && !now.has(before[k])) await deleteImage(before[k]).catch(() => {});
  return Response.json({ ok: true });
}

/** Delete a campaign, its figures and its pictures. */
export async function DELETE(_req, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid campaign");
  await connectDB();
  const mine = await AdCampaign.findById(id).select("boostId").lean();
  if (mine?.boostId) return bad("This banner was bought through Boost, so deleting it here would leave the booking saying it is running. Cancel the booking in Deals → Boost instead.", 409);
  const doc = await AdCampaign.findByIdAndDelete(id).lean();
  if (!doc) return bad("Campaign not found", 404);
  await AdStat.deleteMany({ adId: id });
  clearNearbyCache();
  for (const k of IMAGES) if (doc[k]) await deleteImage(doc[k]).catch(() => {});
  return Response.json({ ok: true });
}
