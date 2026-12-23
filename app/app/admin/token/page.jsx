import AdminSubTabs from "@/components/AdminSubTabs";
import { RBT_TABS, visibleTabs } from "@/components/adminTabs";
import BurnNowButton from "@/components/BurnNowButton";
import HeldBurnDays from "@/components/HeldBurnDays";
import MissedBurnDays from "@/components/MissedBurnDays";
import { AUTO_WINDOW_DAYS } from "@/lib/burnWindow";
import TokenSetupForm from "@/components/TokenSetupForm";
import TokenSwitches from "@/components/TokenSwitches";
import TokenWallet from "@/components/TokenWallet";
import { getTokenSettings } from "@/lib/tokenSettings";
import { holdDiscountStatus, TOKEN_SYMBOL } from "@/lib/holdDiscount";
import { DEFAULT_TIERS } from "@/lib/holdDiscountCore";
import { MAX_HOLD_DISCOUNT_PCT } from "@/lib/pricing";
import { connectDB } from "@/lib/db";
import Shop from "@/models/Shop";
import { card } from "@/components/ui";
import { fmtNum } from "@/lib/format";
import { requirePagePerm } from "@/lib/session";
import { explorerAddress, explorerTx, getTokenStatus, heldDays, INITIAL_SUPPLY, NETWORKS } from "@/lib/token";
import Rating from "@/models/Rating";

export const metadata = { title: "Token · Admin" };
export const dynamic = "force-dynamic";

const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const fmtDay = (key) => dayFmt.format(new Date(`${key}T00:00:00Z`));
const fmtUnix = (s) => dayFmt.format(new Date(s * 1000));
const tok = (n) => (n == null ? "—" : fmtNum(Math.round(n)));
const pctOf = (n) => (n == null ? "" : `${((n / INITIAL_SUPPLY) * 100).toFixed(n && n / INITIAL_SUPPLY < 0.001 ? 4 : 2)}%`);

const STATUS = {
  confirmed: ["✓ Burned", "bg-emerald-100 text-emerald-800"],
  skipped: ["No ratings / skipped", "bg-stone-100 text-stone-600"],
  held: ["Waiting for your OK", "bg-red-100 text-red-800"],
  pending: ["Waiting", "bg-amber-100 text-amber-900"],
  sent: ["Check BscScan", "bg-amber-100 text-amber-900"],
  failed: ["Failed, will retry", "bg-red-100 text-red-800"],
};

function Short({ c, a }) {
  if (!a) return <span className="text-muted">not set</span>;
  const link = explorerAddress(c, a);
  const text = `${a.slice(0, 6)}…${a.slice(-4)}`;
  return link ? (
    <a href={link} target="_blank" rel="noreferrer" className="font-mono text-brand-700 underline">
      {text}
    </a>
  ) : (
    <span className="font-mono">{text}</span>
  );
}

function Figure({ label, value, hint }) {
  return (
    <div className="rounded-xl bg-stone-50 p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-lg font-bold tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-muted">{hint}</dd>}
    </div>
  );
}

export default async function TokenPage() {
  const me = await requirePagePerm("token");
  await connectDB();
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [{ config: c, chain, burns, error, missed }, settings, hold, linked, discounted, held, ticketStats] = await Promise.all([
    getTokenStatus(),
    getTokenSettings(),
    holdDiscountStatus(),
    Shop.countDocuments({ tokenWallet: { $type: "string" } }),
    Shop.countDocuments({ tokenDiscountPct: { $gt: 0 } }),
    heldDays(),
    Rating.aggregate([{ $match: { createdAt: { $gte: dayAgo } } }, { $group: { _id: null, all: { $sum: 1 }, ticketed: { $sum: { $cond: ["$verified", 1, 0] } } } }]),
  ]);
  const tk = ticketStats[0] || { all: 0, ticketed: 0 };
  const confirmed = burns.filter((b) => b.status === "confirmed");
  const recentDaily = confirmed.slice(0, 7).reduce((a, b) => a + (b.tokens || 0), 0) / Math.max(1, Math.min(7, confirmed.length));
  const poolDaysLeft = chain?.burnPool && recentDaily ? Math.round(chain.burnPool / recentDaily) : null;

  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, RBT_TABS)} />
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div>
          <h1 className="text-xl font-bold">Review Booster Token (RBT)</h1>
          <p className="text-sm text-muted">
            {c.perRating} RBT burned for every real rating, once a day, from the 20% burn pool. A shop earns burn for at most {fmtNum(c.perShopDaily)} ratings a day.
          </p>
        </div>
        {c.network && (
          <span className={`ml-auto rounded-full px-3 py-1 text-xs font-bold ${c.network.real ? "bg-red-100 text-red-800" : "bg-sky-100 text-sky-800"}`}>
            {c.network.real ? "⚠ " : ""}
            {c.network.label}
          </span>
        )}
      </div>

      <TokenSwitches
        settings={settings}
        vesting={chain?.vesting ? { cliff: fmtUnix(chain.vesting.cliff), end: fmtUnix(chain.vesting.end) } : null}
      />

      <HeldBurnDays days={held} canBurn={c.canBurn} real={c.network?.real} perRating={c.perRating} maxPerDay={c.maxPerDay} />

      <section className={`${card} space-y-1 text-sm`}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">Scan tickets (protection against fake ratings)</h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${c.ticketsFrom ? "bg-emerald-100 text-emerald-800" : "bg-stone-100 text-stone-600"}`}>
            {c.ticketsFrom ? `Counting starts ${fmtDay(c.ticketsFrom)}` : "Not required yet"}
          </span>
        </div>
        <p>
          Last 24 hours: <b>{fmtNum(tk.ticketed)}</b> of <b>{fmtNum(tk.all)}</b> new ratings came with a valid ticket
          {tk.all > 0 ? ` (${Math.round((tk.ticketed / tk.all) * 100)}%)` : ""}.
        </p>
        <p className="text-muted">
          Each customer’s rating page gets a one-time ticket. Ratings without one are still saved and shown to the owner, but once you switch the rule on (Switches, above) they don’t count toward the burn.
          Switch it on when this shows close to 100%. Each shop can earn burn for at most {fmtNum(c.perShopDaily)} ratings a day, and the burn is capped at {fmtNum(c.maxPerDay)} RBT a day.
        </p>
      </section>

      <section className={`${card} space-y-2 text-sm`}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">Owner discount: hold {TOKEN_SYMBOL}, pay less</h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${hold.active ? "bg-emerald-100 text-emerald-800" : "bg-stone-100 text-stone-600"}`}>
            {hold.active ? "Live" : "Not live"}
          </span>
        </div>
        <p className="text-muted">
          {hold.tiers.map((t) => `Hold ${fmtNum(t.min)} ${TOKEN_SYMBOL} → ${t.pct}% off`).join(" · ")}. Applies to the base plan only (not Offers). Change the levels in <b>Token settings</b> below.
        </p>
        <p>
          <b>{linked}</b> {linked === 1 ? "shop has" : "shops have"} a linked wallet · <b>{discounted}</b> {discounted === 1 ? "gets" : "get"} a discount now.
        </p>
        {hold.warning && <p className="text-amber-800">⚠ {hold.warning}</p>}
        {!hold.active && (
          <ul className="list-disc space-y-0.5 pl-5 text-amber-900">
            {hold.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </section>

      {!c.configured ? (
        <section className={`${card} space-y-2 text-sm`}>
          <h2 className="font-semibold">Not set up yet</h2>
          <p className="text-muted">
            The token isn’t connected to this app. Deploy it on the BNB test network first (see <b>token/LAUNCH.md</b>), then type the
            network and the addresses it prints into <b>Token settings</b> below. No redeploy is needed.
          </p>
        </section>
      ) : null}

      <TokenSetupForm
        open={!c.configured}
        cfg={settings.cfg}
        sources={c.sources}
        effective={{
          network: c.networkKey,
          rpc: c.rpc,
          token: c.token,
          vesting: c.vesting,
          liquidity: c.liquidity,
          pair: c.pair,
          reserve: c.reserve,
          startDay: c.startDay,
          perRating: c.perRating,
          maxPerDay: c.maxPerDay,
          perShopDaily: c.perShopDaily,
          holdMin: c.holdMin,
          holdRatio: c.holdRatio,
          tiers: hold.tiers,
        }}
        defaultTiers={DEFAULT_TIERS}
        maxPct={MAX_HOLD_DISCOUNT_PCT}
        networks={Object.entries(NETWORKS).map(([id, n]) => ({ id, label: n.label, real: n.real }))}
        hasBurnKey={c.hasBurnKey}
        history={settings.cfgHistory}
        savedAt={settings.cfgAt}
        savedBy={settings.cfgBy}
      />

      {c.problems.length > 0 && c.configured && (
        <section className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200">
          <p className="font-semibold">Burning is paused until these are done:</p>
          <ul className="mt-1 list-disc pl-5">
            {c.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      )}

      {error && (
        <p className="rounded-2xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">Couldn’t read the blockchain right now: {error}</p>
      )}

      {chain && (
        <>
          <section className={`${card} space-y-4`}>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <h2 className="font-semibold">Supply</h2>
              <span className="text-muted">· token</span>
              <Short c={c} a={c.token} />
            </div>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Figure label="Total supply now" value={tok(chain.supply)} hint={`of ${fmtNum(INITIAL_SUPPLY)} created`} />
              <Figure label="Burned so far" value={tok(chain.burned)} hint={pctOf(chain.burned)} />
              <Figure
                label="Burn wallet (on the server)"
                value={tok(chain.burnPool)}
                hint={
                  poolDaysLeft != null ? (
                    <span className={poolDaysLeft < 14 ? "font-semibold text-red-700" : ""}>
                      ≈ {fmtNum(poolDaysLeft)} days of burns{poolDaysLeft < 14 ? ": top up from the reserve" : ""}
                    </span>
                  ) : (
                    "ready for daily burns"
                  )
                }
              />
              <Figure label="Burn reserve (cold)" value={c.reserve ? tok(chain.reserve) : "—"} hint={c.reserve ? <Short c={c} a={c.reserve} /> : "set it in Token settings"} />
              <Figure label="Liquidity wallet" value={tok(chain.liquidity)} hint={<Short c={c} a={c.liquidity} />} />
              <Figure label="PancakeSwap pool" value={c.pair ? tok(chain.pair) : "—"} hint={c.pair ? <Short c={c} a={c.pair} /> : "added at launch"} />
              <Figure
                label="Burn wallet gas"
                value={chain.burnGasBnb == null ? "—" : `${chain.burnGasBnb.toFixed(4)} BNB`}
                hint={chain.lowGas ? <span className="font-semibold text-red-700">⚠ Low: add BNB so burns can run</span> : <Short c={c} a={chain.burnWallet} />}
              />
            </dl>
          </section>

          {chain.vesting && (
            <section className={`${card} space-y-3`}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <h2 className="font-semibold">Team 50%</h2>
                <span className="text-muted">· lock</span>
                <Short c={c} a={c.vesting} />
              </div>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Figure
                  label="Team wallet (free)"
                  value={tok(chain.vesting.teamFree)}
                  hint={chain.vesting.unlockedAtLaunch != null ? `${tok(chain.vesting.unlockedAtLaunch)} free at launch + released` : null}
                />
                <Figure label="Still locked" value={tok(chain.vesting.locked)} />
                <Figure label="Released so far" value={tok(chain.vesting.released)} />
                <Figure label="Can be released now" value={tok(chain.vesting.releasable)} />
              </dl>
              <p className="text-sm text-muted">
                Nothing unlocks before <b className="text-ink">{fmtUnix(chain.vesting.cliff)}</b>; then it unlocks steadily until{" "}
                <b className="text-ink">{fmtUnix(chain.vesting.end)}</b>, only to <Short c={c} a={chain.vesting.beneficiary} />. Anyone can
                check this schedule on BscScan.
              </p>
            </section>
          )}
        </>
      )}

      {c.configured && (
        <MissedBurnDays days={missed?.days} truncated={missed?.truncated} windowDays={AUTO_WINDOW_DAYS} canBurn={c.canBurn} real={c.network?.real} perRating={c.perRating} />
      )}

      {c.configured && (
        <section className={`${card} space-y-3`}>
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h2 className="font-semibold">Daily burns</h2>
              <p className="text-xs text-muted">
                Runs every night at about 3 AM for the day before{c.startDay ? `, starting ${fmtDay(c.startDay)}` : ""}. A day is never burned twice. Up to 7 days are burned per night, going back at most {AUTO_WINDOW_DAYS} days; older days wait here for you to burn or skip them.
              </p>
            </div>
            <span className="ml-auto">
              <BurnNowButton disabled={!c.canBurn} />
            </span>
          </div>
          {burns.length === 0 ? (
            <p className="text-sm text-muted">No burns yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-left text-xs text-muted">
                    <th className="py-2 pr-3 font-medium">Day</th>
                    <th className="py-2 pr-3 text-right font-medium">Ratings</th>
                    <th className="py-2 pr-3 text-right font-medium">RBT burned</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 font-medium">Transaction</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {burns.map((b) => {
                    const [label, cls] = STATUS[b.status] || [b.status, "bg-stone-100"];
                    const link = explorerTx(c, b.txHash);
                    return (
                      <tr key={b._id} className="border-b border-stone-100 last:border-0">
                        <td className="py-2 pr-3 whitespace-nowrap">{fmtDay(b._id)}</td>
                        <td className="py-2 pr-3 text-right" title={b.rawRatings != null && b.rawRatings !== b.ratings ? `${fmtNum(b.rawRatings)} ratings in total; ${fmtNum(b.ratings)} counted` : undefined}>
                          {fmtNum(b.ratings)}
                          {b.rawRatings != null && b.rawRatings > b.ratings ? <span className="text-xs text-muted"> / {fmtNum(b.rawRatings)}</span> : null}
                        </td>
                        <td className="py-2 pr-3 text-right">{fmtNum(b.status === "confirmed" ? b.tokens : 0)}</td>
                        <td className="py-2 pr-3">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`} title={b.error || b.note || ""}>
                            {label}
                          </span>
                        </td>
                        <td className="py-2">
                          {link ? (
                            <a href={link} target="_blank" rel="noreferrer" className="font-mono text-xs text-brand-700 underline">
                              {b.txHash.slice(0, 10)}…
                            </a>
                          ) : b.txHash ? (
                            <span className="font-mono text-xs">{b.txHash.slice(0, 10)}…</span>
                          ) : (
                            <span className="text-xs text-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {c.configured && <TokenWallet token={c.token} chainId={c.network.chainId} symbol={chain?.symbol || "RBT"} />}
    </div>
  );
}
