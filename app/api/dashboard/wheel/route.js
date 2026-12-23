import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";
import Offer from "@/models/Offer";
import WheelSpin from "@/models/WheelSpin";

/**
 * Staff check a customer's prize code, and mark it used.
 * Body: { code, mark?: boolean }. Returns { status: "valid" | "used" | "expired", prize, offer, ... }.
 */
export async function POST(req) {
  const { user, error } = await requireApiRole("owner");
  if (error) return error;
  const { code, mark } = await readJson(req);
  let c = typeof code === "string" ? code.trim().toUpperCase().replace(/\s+/g, "") : "";
  if (/^[A-Z0-9]{6}$/.test(c)) c = `SW-${c}`; // staff often type only the six letters and digits
  if (/^SW[A-Z0-9]{6}$/.test(c)) c = `SW-${c.slice(2)}`; // or forget the dash
  if (!/^SW-[A-Z0-9]{6}$/.test(c)) return bad("A prize code looks like SW-AB12CD");
  await connectDB();
  let spin = await WheelSpin.findOne({ code: c, shopId: user.shopId }).lean();
  if (!spin) return bad("No prize with this code at your shop", 404);
  const now = new Date();
  let justMarked = false;
  if (mark && !spin.redeemedAt && spin.expiresAt > now) {
    const done = await WheelSpin.findOneAndUpdate({ _id: spin._id, redeemedAt: null }, { $set: { redeemedAt: now } }, { new: true }).lean();
    if (done) {
      spin = done;
      justMarked = true;
    } else spin = await WheelSpin.findById(spin._id).lean(); // someone else just marked it
  }
  const offer = await Offer.findById(spin.offerId).select("text").lean();
  const status = spin.redeemedAt ? "used" : spin.expiresAt <= now ? "expired" : "valid";
  return Response.json({ status, code: c, prize: spin.label, offer: offer?.text || "", expiresAt: spin.expiresAt, redeemedAt: spin.redeemedAt || null, marked: justMarked });
}
