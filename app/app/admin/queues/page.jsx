import AdminQueues from "@/components/AdminQueues";
import AdminSubTabs from "@/components/AdminSubTabs";
import { SERVICES_TABS, visibleTabs } from "@/components/adminTabs";
import { queuePage } from "@/lib/queuePage";
import { requirePagePerm } from "@/lib/session";

export const metadata = { title: "Queues · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** The three queues, each with its own switch (all off until switched on), and what is waiting now. */
export default async function QueuesPage() {
  const me = await requirePagePerm("services");
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, SERVICES_TABS)} />
      <div>
        <h1 className="text-xl font-bold">Queues</h1>
        <p className="text-sm text-muted">
          For when the app gets very busy. With a queue on, work waits in line for a moment and is done together. Customers, lari vendors and shop owners see no difference. Off means everything is done at once, as before. Ratings and feedback never wait.
        </p>
      </div>
      <AdminQueues initial={await queuePage()} />
    </div>
  );
}
