import { unstable_cache } from "next/cache";
import { NEARBY_TAG } from "@/lib/deals";
import { getOpts } from "@/lib/nearbyOpts";

export const dynamic = "force-static";
export const revalidate = 1800;

// Gives this answer the tag the admin's changes drop (clearNearbyCache); the one made while the site is being built lives 30 seconds, and so does one made without the database.
const tagged = unstable_cache(async () => true, ["nearby-look"], { tags: [NEARBY_TAG] });
const short = unstable_cache(async () => true, ["nearby-look-short"], { revalidate: 30, tags: [NEARBY_TAG] });

/** Which look the customer app has now, and since when: { on, at }. A saved answer, so an open app can ask it without waking a server or the database. */
export async function GET() {
  if (process.env.NEXT_PHASE === "phase-production-build") {
    await short();
    return Response.json({ on: null, at: 0 });
  }
  const { lookCustomer, lookAt, unsure } = await getOpts({ fresh: true });
  await (unsure ? short() : tagged());
  return Response.json({ on: unsure ? null : lookCustomer, at: unsure ? 0 : lookAt });
}
