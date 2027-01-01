import { unstable_cache } from "next/cache";
import { NEARBY_TAG } from "@/lib/deals";
import { getOpts } from "@/lib/nearbyOpts";

// Asked as /api/nearby/look (next.config.mjs). The [now] in the folder's name keeps it from being made while the site is being built, when the
// admin's switches can't be read: it is made the first time it is asked for.
export const dynamic = "force-static";
export const revalidate = 1800;
export const generateStaticParams = () => [];

// Gives this answer the tag the admin's changes drop (clearNearbyCache); one made without the database lives 30 seconds.
const tagged = unstable_cache(async () => true, ["nearby-look"], { tags: [NEARBY_TAG] });
const short = unstable_cache(async () => true, ["nearby-look-short"], { revalidate: 30, tags: [NEARBY_TAG] });

/** Which look the customer app has now, and since when: { on, at }. A saved answer, so an open app can ask it without waking a server or the database. */
export async function GET() {
  const { lookCustomer, lookAt, unsure } = await getOpts({ fresh: true });
  await (unsure ? short() : tagged());
  return Response.json({ on: unsure ? null : lookCustomer, at: unsure ? 0 : lookAt });
}
