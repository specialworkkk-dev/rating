import { after } from "next/server";
import { cronAuthorized } from "@/lib/cronAuth";
import { slotById } from "@/lib/nearbyPushCore";
import { noteGroups, workGroups } from "@/lib/pushGroups";

export const maxDuration = 300; // it stops in time by itself
export const dynamic = "force-dynamic";

const BUDGET_MS = 265_000;

/** One worker of the notification queue. The app calls this itself (lib/pushGroups.js), several times at once; a scheduler never has to. Answers at once and works after that. */
export async function GET(req) {
  if (!cronAuthorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const run = new URL(req.url).searchParams.get("run") || "";
  if (!/^\d{4}-\d\d-\d\d:/.test(run) || !slotById(run.slice(11))) return Response.json({ error: "Unknown run" }, { status: 400 });
  const stopAt = Date.now() + BUDGET_MS;
  after(async () => {
    try {
      if (await workGroups(run, { stopAt })) await noteGroups(run);
    } catch (err) {
      console.error("[nearby-push] a notification worker stopped:", err?.message);
    }
  });
  return Response.json({ status: "working" }, { status: 202 });
}
