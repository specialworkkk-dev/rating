import { after } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { memLimit } from "@/lib/memLimit";
import { getClientIp, hashIp, ipGroup, MINUTE, tooMany } from "@/lib/rateLimit";
import { isShopActive } from "@/lib/shop";
import { bumpPeriods, bumpTotals } from "@/lib/totals";
import Scan from "@/models/Scan";
import { getShopForScan } from "@/lib/shopCache";
import { isOwnerOfShop } from "@/lib/viewer";
import { issueTicket } from "@/lib/scanTicket";
import { ticketSecret } from "@/lib/ticketSecret";
import { checkQrKey } from "@/lib/shopQr";

// One call per rating-page visit. It does two jobs at once:
//  1. counts the scan (only when `count` is true: the first open in this
//     browser session, so reloads are not counted twice), and
//  2. tells the page whether the viewer is this shop's own logged-in owner.
export async function POST(req) {
  // The busiest call of all (every visit): its guard lives in memory, so it costs no database write.
  const rl = memLimit(`scan:${hashIp(ipGroup(getClientIp(req)))}`, { limit: 60, windowMs: 10 * MINUTE });
  if (!rl.ok) return tooMany(rl.retryAfter);

  const { slug, source, count = true, k } = await readJson(req);
  if (typeof slug !== "string" || !slug) return bad("slug is required");

  // From the shop cache (no database read). A paused or ended shop is still caught: the dates are checked against the clock here.
  const shop = await getShopForScan(slug);
  if (!shop) return bad("Shop not found", 404);
  if (!isShopActive(shop)) return Response.json({ ok: false, paused: true });

  // The owner opening their own rating page is not a customer scan.
  if (await isOwnerOfShop(shop._id)) return Response.json({ ok: true, ownShop: true });

  if (count) {
    const shopOid = new mongoose.Types.ObjectId(shop._id);
    // Counted right after the answer is sent (the customer's page doesn't wait for three database writes).
    const scanSource = source === "nfc" ? "nfc" : "qr";
    after(() =>
      connectDB()
        .then(() => Promise.all([Scan.create({ shopId: shopOid, source: scanSource }), bumpTotals(shopOid, { scans: 1 }), bumpPeriods(shopOid, new Date(), { scans: 1 })]))
        .catch((e) => console.error("[scan] count failed", String(e?.message || e).slice(0, 120)))
    );
  }
  // A ticket for this visit (reloads get a fresh one too). The rating brings it back; see lib/scanTicket.js.
  // A shop with the signed QR only hands out a ticket to a visit that came from its printed QR (a good key). The rating
  // page works either way, and the rating is saved either way; without a ticket it just doesn't count toward the burn.
  let ticket = null;
  try {
    if (!shop.qrSigned || checkQrKey(ticketSecret(), k, String(shop._id), shop.qrVersion || 1)) ticket = issueTicket(ticketSecret(), String(shop._id));
  } catch {}
  return Response.json({ ok: true, ownShop: false, ticket });
}
