import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { ownerDeal } from "@/lib/deals";
import { shopFromLink } from "@/lib/dealsAccess";
import { istToday } from "@/lib/dealsCore";
import { bad, readJson } from "@/lib/http";
import { getOpts } from "@/lib/nearbyOpts";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import Deal from "@/models/Deal";

/**
 * "Sold out today" (lari wala only, while the admin has it on). The product stays listed, marked, and is itself again the next day: only the day
 * is saved (lib/todayCore.js). Its last day, its price and the bill don't change. Body: { sold: true } or { sold: false } to take it back.
 */
export async function PUT(req, { params }) {
  const { shop, error } = await shopFromLink();
  if (error) return error;
  if (!(await getOpts({ fresh: true })).soldOut) return bad("Not available", 403);
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Product not found", 404);
  const rl = await rateLimit(`dealsold:${shop._id}`, { limit: 300, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const { sold } = await readJson(req);
  if (typeof sold !== "boolean") return bad("Nothing to change");
  await connectDB();
  const now = new Date();
  const deal = await Deal.findOneAndUpdate({ _id: id, shopId: shop._id, endsAt: { $gte: now } }, sold ? { $set: { soldOn: istToday(now) } } : { $unset: { soldOn: "" } }, { new: true }).lean(); // only their own, and only one that is running
  if (!deal) return bad("Product not found", 404);
  // The kept lists are not thrown away here: thousands of laris tap in the same morning hour, and each list is made again within seconds anyway (bodyMemoMs).
  return Response.json({ deal: ownerDeal(deal) });
}
