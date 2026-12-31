import { answerSoon } from "@/lib/cronAnswer";
import { tickCounts } from "@/lib/countQueue";
import { cronAuthorized, ownAddress } from "@/lib/cronAuth";
import { runDue } from "@/lib/nearbyPush";

export const maxDuration = 300; // with very many phones; lib/nearbyPush.js stops in time
export const dynamic = "force-dynamic";

/**
 * Sends the "Remind me" notifications that are due, then carries on with a time of day (/api/cron/nearby-push) that still has phones waiting.
 * Call it every 15 to 30 minutes with the cron secret. &dry=1 only shows which reminders would go.
 */
export async function GET(req) {
  if (!cronAuthorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (new URL(req.url).searchParams.get("dry") === "1") return Response.json(await runDue({ dry: true }));
  const work = async () => {
    const r = await runDue({ origin: ownAddress(req) });
    await tickCounts().catch((err) => console.error("[queue] the waiting counts could not be saved:", err?.message)); // in case nobody calls /api/cron/queue
    return r;
  };
  return answerSoon(work(), (r) => Response.json(r));
}
