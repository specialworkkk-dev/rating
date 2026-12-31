import { answerSoon } from "@/lib/cronAnswer";
import { cronAuthorized, ownAddress } from "@/lib/cronAuth";
import { tickCounts } from "@/lib/countQueue";
import { connectDB } from "@/lib/db";
import { resumeGroups } from "@/lib/pushGroups";
import { noteQueue } from "@/lib/queues";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * The queues' own job (Admin → Services → Queues): saves the taps, likes and visits that are waiting, and goes on with notifications that are not
 * finished. Call it every minute with the cron secret. With the queues switched off it does nothing, and calling it twice at once is safe.
 */
export async function GET(req) {
  if (!cronAuthorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const stopAt = Date.now() + 265_000;
  const work = async () => {
    await connectDB();
    await noteQueue({ qTick: new Date() });
    const wrong = (what) => (err) => {
      console.error(`[queue] the every-minute job failed at the ${what}:`, err?.message);
      return { status: "failed" };
    };
    const [counts, push] = await Promise.all([tickCounts().catch(wrong("counts")), resumeGroups({ stopAt, origin: ownAddress(req) }).catch(wrong("notifications"))]);
    return { counts, push };
  };
  return answerSoon(work(), (r) => Response.json(r));
}
