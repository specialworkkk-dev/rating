import { cache } from "react";
import { currentUserShop, requirePageRole } from "@/lib/session";
import { pauseReason } from "@/lib/shop";

/**
 * The signed-in owner, their shop and whether it is paused. cache() makes the
 * owner layout (header) and the page share one lookup per request.
 */
export const getOwnerContext = cache(async () => {
  const user = await requirePageRole("owner"); // admins are sent to /admin
  const shop = user.shopId ? await currentUserShop() : null; // already fetched together with the user
  return { user, shop, paused: shop ? pauseReason(shop) : null };
});
