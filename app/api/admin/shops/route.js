import { clearAdminShops } from "@/lib/adminHome";
import { bad, readJson } from "@/lib/http";
import { getTermsVersion } from "@/lib/tokenSettings";
import { can, shopEditFieldsOnly } from "@/lib/permissions";
import { requireApiPerm } from "@/lib/session";
import { clearShopCache } from "@/lib/shopCache";
import { adminShop, endOfPlanDay, parseShopInput } from "@/lib/shopInput";
import Shop from "@/models/Shop";
import User from "@/models/User";

const TRIAL_DAYS = 15;

export async function GET() {
  const { error } = await requireApiPerm("shops_view");
  if (error) return error;

  const shops = await Shop.find().sort({ createdAt: -1 }).lean();
  const owners = await User.find({ _id: { $in: shops.map((s) => s.ownerId).filter(Boolean) } })
    .select("name email")
    .lean();
  const byId = Object.fromEntries(owners.map((o) => [String(o._id), o]));
  const termsVersion = await getTermsVersion();
  return Response.json({ shops: shops.map((s) => adminShop(s, byId[String(s.ownerId)], termsVersion)) });
}

export async function POST(req) {
  const { user, error } = await requireApiPerm("shops_edit");
  if (error) return error;

  // Someone without "Plan & payment" adds the shop with the standard price and trial: price, status and add-ons are ignored.
  const body = await readJson(req);
  const parsed = parseShopInput(can(user, "plan") ? body : shopEditFieldsOnly(body));
  if (parsed.error) return bad(parsed.error);
  const data = parsed.data;

  data.status ??= "trial";
  if (data.status === "trial" && !data.trialEndsAt) {
    data.trialEndsAt = endOfPlanDay(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
  }

  try {
    const shop = await Shop.create(data);
    clearShopCache(shop.slug); // a "not found" for this link may have been cached
    await clearAdminShops(); // the list shows the new shop at once
    return Response.json({ shop: adminShop(shop.toObject(), null, await getTermsVersion()) }, { status: 201 });
  } catch (err) {
    if (err?.code === 11000) return bad("That link name is already taken", 409);
    throw err;
  }
}
