import AdminSubTabs from "@/components/AdminSubTabs";
import { RBT_TABS, visibleTabs } from "@/components/adminTabs";
import CoinCardMaker from "@/components/CoinCardMaker";
import CoinCelebrations from "@/components/CoinCelebrations";
import CoinMilestones from "@/components/CoinMilestones";
import MilestoneApprovals from "@/components/MilestoneApprovals";
import { scanContext } from "@/lib/scanContext";
import { appScanTotal } from "@/lib/coinMilestones";
import CoinPostsManager from "@/components/CoinPostsManager";
import CoinSettingsForm from "@/components/CoinSettingsForm";
import { card, fmtDateTime } from "@/components/ui";
import { chatFromTelegramUrl } from "@/lib/coinCards";
import { readCardLog, readCoinSettings } from "@/lib/coinSettings";
import { telegramStatus } from "@/lib/telegramSend";
import { connectDB } from "@/lib/db";
import { fmtNum } from "@/lib/format";
import { requirePagePerm } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import CoinInterest from "@/models/CoinInterest";
import CoinPost from "@/models/CoinPost";

export const metadata = { title: "Coin · Admin" };
export const dynamic = "force-dynamic";

const istDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const dayLabel = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

function lastSevenDays() {
  const out = [];
  const now = Date.now();
  for (let i = 0; i < 7; i++) out.push(istDay.format(new Date(now - i * 86_400_000)));
  return out; // newest first, "YYYY-MM-DD"
}

function Figure({ label, value, hint }) {
  return (
    <div className="rounded-xl bg-stone-50 p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-2xl font-bold tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-muted">{hint}</dd>}
    </div>
  );
}

export default async function CoinAdminPage() {
  const me = await requirePagePerm("coin");
  await connectDB();
  const days = lastSevenDays();
  const [settings, apiBase, totals, perDay, latest, postRows, scanTotal, cardLog, scanCtx] = await Promise.all([
    readCoinSettings(),
    siteUrl(),
    CoinInterest.aggregate([
      {
        $group: {
          _id: null,
          joined: { $sum: { $cond: [{ $eq: ["$choice", "join"] }, 1, 0] } },
          notNow: { $sum: { $cond: [{ $eq: ["$choice", "not_join"] }, 1, 0] } },
          telegram: { $sum: { $cond: [{ $gt: ["$telegramClicks", 0] }, 1, 0] } },
        },
      },
    ]),
    CoinInterest.aggregate([
      { $match: { createdAt: { $gte: new Date(Date.now() - 8 * 86_400_000) } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } },
          joined: { $sum: { $cond: [{ $eq: ["$choice", "join"] }, 1, 0] } },
          notNow: { $sum: { $cond: [{ $eq: ["$choice", "not_join"] }, 1, 0] } },
        },
      },
    ]),
    CoinInterest.find({ name: { $type: "string", $ne: "" } }).sort({ updatedAt: -1 }).limit(20).select("name choice updatedAt").lean(),
    CoinPost.find().sort({ createdAt: -1 }).limit(30).lean(),
    appScanTotal().catch(() => 0),
    readCardLog().catch(() => []),
    scanContext().catch(() => ({ today: 0, yesterday: 0, usual: 0, top: null })),
  ]);
  const posts = postRows.map((p) => ({
    id: String(p._id),
    kind: p.kind,
    title: p.title,
    pinned: Boolean(p.pinned),
    hidden: Boolean(p.hidden),
    startsAt: p.startsAt ? p.startsAt.toISOString() : null,
    createdAt: p.createdAt ? p.createdAt.toISOString() : null,
  }));
  const t = totals[0] || { joined: 0, notNow: 0, telegram: 0 };
  const byDay = new Map(perDay.map((r) => [r._id, r]));

  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, RBT_TABS)} />
      <div>
        <h1 className="text-xl font-bold">RBT coin page</h1>
        <p className="text-sm text-muted">A separate public page for the coin community. Off until you switch it on. No emails, wallets or IP addresses are stored.</p>
      </div>

      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">People</h2>
        <dl className="grid grid-cols-3 gap-3">
          <Figure label="Joined" value={fmtNum(t.joined)} />
          <Figure label="Not now" value={fmtNum(t.notNow)} />
          <Figure label="Telegram opened" value={fmtNum(t.telegram)} hint="people who tapped it" />
        </dl>
        <p className="text-xs text-muted">One answer per device; a later answer replaces the earlier one.</p>
      </section>

      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">Last 7 days</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">Day</th>
                <th className="py-2 pr-3 text-right font-medium">Joined</th>
                <th className="py-2 text-right font-medium">Not now</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {days.map((d) => {
                const r = byDay.get(d);
                return (
                  <tr key={d} className="border-b border-stone-100 last:border-0">
                    <td className="py-2 pr-3 whitespace-nowrap">{dayLabel.format(new Date(`${d}T00:00:00Z`))}</td>
                    <td className="py-2 pr-3 text-right">{fmtNum(r?.joined || 0)}</td>
                    <td className="py-2 text-right">{fmtNum(r?.notNow || 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">Counted by the day a device first answered (India time).</p>
      </section>

      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">Latest names</h2>
        {latest.length === 0 ? (
          <p className="text-sm text-muted">No names yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-200 text-left text-xs text-muted">
                  <th className="py-2 pr-3 font-medium">Name</th>
                  <th className="py-2 pr-3 font-medium">Answer</th>
                  <th className="py-2 font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {latest.map((p) => (
                  <tr key={String(p._id)} className="border-b border-stone-100 last:border-0">
                    <td className="py-2 pr-3 break-all">{p.name}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{p.choice === "join" ? "Joined" : "Not now"}</td>
                    <td className="py-2 whitespace-nowrap text-muted">{fmtDateTime(p.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={`${card} space-y-3`}>
        <div>
          <h2 className="font-semibold">Celebrations</h2>
          <p className="text-sm text-muted">Pick one and it plays full screen on the coin page for everyone who has it open: a big moment for a new burn, a listing or a milestone.</p>
        </div>
        <CoinCelebrations enabled={settings.enabled} origin={settings.origin} last={settings.celebration} />
      </section>

      <section className={`${card} space-y-3`}>
        <div>
          <h2 className="font-semibold">Cards for Telegram</h2>
          <p className="text-sm text-muted">Make a picture card (news, burn report, milestone, event…), download it, or post it to your Telegram channel with one button.</p>
        </div>
        <CoinCardMaker
          {...telegramStatus()}
          chat={settings.tgChat}
          suggestedChat={chatFromTelegramUrl(settings.telegramUrl) || ""}
          footerDefault={settings.origin ? settings.origin.replace(/^https?:\/\//, "") : ""}
          log={cardLog}
        />
      </section>

      <section className={`${card} space-y-3`}>
        <div>
          <h2 className="font-semibold">Milestones (all shops’ scans)</h2>
          <p className="text-sm text-muted">When the whole app passes a number of scans, the coin page plays a celebration and announces a fixed bonus burn. Off until you switch it on.</p>
        </div>
        <MilestoneApprovals pending={settings.milestones.filter((m) => m.pendingAt && !m.reachedAt)} context={scanCtx} autoPublish={settings.milestonesAutoPublish} />
        <CoinMilestones key={settings.milestones.map((m) => `${m._id}:${m.reachedAt ? 1 : 0}${m.pendingAt ? 1 : 0}`).join(",")} on={settings.milestonesOn} milestones={settings.milestones} total={scanTotal} coinOn={settings.enabled} />
      </section>

      <section className={`${card} space-y-3`}>
        <div>
          <h2 className="font-semibold">Updates on the coin page</h2>
          <p className="text-sm text-muted">News, events with a countdown, and a one-line banner. They show on the coin page within a minute.</p>
        </div>
        <CoinPostsManager posts={posts} />
      </section>

      <section className={card}>
        <h2 className="mb-3 font-semibold">Settings</h2>
        <CoinSettingsForm settings={settings} apiUrl={apiBase} />
      </section>
    </div>
  );
}
