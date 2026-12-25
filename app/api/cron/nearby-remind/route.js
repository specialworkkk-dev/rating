import { cronAuthorized } from "@/lib/cronAuth";
import { runReminders } from "@/lib/nearbyPush";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Sends the "Remind me" notifications that are due. Call it every 15 to 30 minutes with the cron secret. &dry=1 only shows what would go. */
export async function GET(req) {
  if (!cronAuthorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json(await runReminders({ dry: new URL(req.url).searchParams.get("dry") === "1" }));
}
