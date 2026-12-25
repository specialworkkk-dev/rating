import { cronAuthorized } from "@/lib/cronAuth";
import { runUsageAlert } from "@/lib/services";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

/**
 * Checks the hosting usage and tells the admin on Telegram when something needs attention (70 % / 90 % of the month's requests or calls,
 * on course to pass the limit, database nearly full, paying shops on the free plan). Call it every hour from the outside scheduler with the
 * cron secret. It only sends when the state changed since its last message, so calling it often is safe. Add &dry=1 to look without sending.
 */
export async function GET(req) {
  if (!cronAuthorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (new URL(req.url).searchParams.get("dry") === "1") {
    const { usageAlertList } = await import("@/lib/services");
    return Response.json({ alerts: await usageAlertList(), sent: false, reason: "dry run" });
  }
  return Response.json(await runUsageAlert());
}
