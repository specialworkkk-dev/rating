// What Admin → Services → Queues shows. Every part is read on its own, so one that doesn't answer never hides the others.
import { countQueueState } from "@/lib/countQueue";
import { vapidStatus } from "@/lib/offers";
import { todaysGroups } from "@/lib/pushGroups";
import { getQueues, queueNotes } from "@/lib/queues";
import { redisCheck } from "@/lib/redis";

export async function queuePage() {
  const [on, notes, redis, push] = await Promise.all([getQueues({ fresh: true }), queueNotes(), redisCheck(), todaysGroups().catch(() => [])]);
  const counts = redis.ok ? await countQueueState().catch(() => null) : null;
  const iso = (d) => (d ? new Date(d).toISOString() : null);
  return {
    on,
    redis,
    counts,
    push: push.map(({ slot, time, groups, open, working, failedGroups, totals, startedAt }) => ({ slot, time, groups, open, working, failedGroups, sent: totals.sent, failed: totals.failed, startedAt: iso(startedAt) })),
    pushKeys: vapidStatus().status === "ok",
    tick: iso(notes.tick),
    save: notes.save ? { at: iso(notes.save.at), saved: notes.save.saved || 0, ms: notes.save.ms || 0 } : null,
    at: new Date().toISOString(),
  };
}
