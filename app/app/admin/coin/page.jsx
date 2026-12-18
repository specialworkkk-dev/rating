import CoinSettingsForm from "@/components/CoinSettingsForm";
import { card, fmtDateTime } from "@/components/ui";
import { readCoinSettings } from "@/lib/coinSettings";
import { connectDB } from "@/lib/db";
import { fmtNum } from "@/lib/format";
import { requirePageRole } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import CoinInterest from "@/models/CoinInterest";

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
  await requirePageRole("admin");
  await connectDB();
  const days = lastSevenDays();
  const [settings, apiBase, totals, perDay, latest] = await Promise.all([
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
  ]);
  const t = totals[0] || { joined: 0, notNow: 0, telegram: 0 };
  const byDay = new Map(perDay.map((r) => [r._id, r]));

  return (
    <div className="space-y-5">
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

      <section className={card}>
        <h2 className="mb-3 font-semibold">Settings</h2>
        <CoinSettingsForm settings={settings} apiUrl={apiBase} />
      </section>
    </div>
  );
}
