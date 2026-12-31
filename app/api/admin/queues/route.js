import { drainCounts, retryAside, saveVisitCounts } from "@/lib/countQueue";
import { bad, readJson } from "@/lib/http";
import { memLimit } from "@/lib/memLimit";
import { dropGroups } from "@/lib/pushGroups";
import { queuePage } from "@/lib/queuePage";
import { QUEUES, setQueue } from "@/lib/queues";
import { redisCheck } from "@/lib/redis";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The queues now (the page asks again every few seconds while it is open). */
export async function GET() {
  const { error } = await requireApiPerm("services");
  if (error) return error;
  return Response.json(await queuePage());
}

/** { queue: "push" | "taps" | "visits", on } switches one; { retry: true } puts the groups that were set aside back in the line. */
export async function PUT(req) {
  const { user, error } = await requireApiPerm("services");
  if (error) return error;
  if (!memLimit(`queues:${user.email}`, { limit: 60, windowMs: 3_600_000 }).ok) return bad("Too many changes. Try again later.", 429);
  const { queue, on, retry } = await readJson(req);
  const noRedis = async () => ((await redisCheck()).ok ? null : bad("Redis doesn’t answer. Check its two keys in Vercel, then try again.", 409));
  if (retry === true) {
    const no = await noRedis();
    if (no) return no;
    await retryAside();
    return Response.json(await queuePage());
  }
  if (!QUEUES.includes(queue) || typeof on !== "boolean") return bad("Invalid");
  if (on && queue !== "push") {
    const no = await noRedis();
    if (no) return no;
  }
  await setQueue(queue, on, user.email);
  if (!on) {
    // What is still waiting is not lost: it is saved now, or goes back to the other way of sending. (What can't be done now, the jobs do.)
    const tidy = { push: () => dropGroups(), taps: () => drainCounts({ budgetMs: 25_000 }), visits: () => saveVisitCounts() }[queue];
    await tidy().catch((err) => console.error(`[queue] switched off "${queue}", but what was waiting could not be handled yet:`, err?.message));
  }
  return Response.json(await queuePage());
}
