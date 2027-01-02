import Link from "next/link";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import { card } from "@/components/ui";
import { areaReport, behaviourReport } from "@/lib/insights";
import { MIN_BASE, shownCount, shownShare } from "@/lib/insightsCore";
import { categoryById, DEAL_CATEGORY_IDS } from "@/lib/dealsCore";
import { getOpts } from "@/lib/nearbyOpts";
import { requirePagePerm } from "@/lib/session";

export const metadata = { title: "Customer behaviour · Admin · Review Booster" };
export const dynamic = "force-dynamic";

const pill = (on) => `rounded-full px-3 py-1.5 text-sm font-medium ${on ? "bg-ink text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`;

/** One block: rows of a label, its total and (when there is enough to say) its share of `base`. */
function Block({ title, note, rows, base, testid }) {
  const top = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <section className={`${card} space-y-2`} data-testid={testid}>
      <h2 className="text-base font-bold">{title}</h2>
      {note && <p className="text-xs text-muted">{note}</p>}
      <ul className="space-y-1.5">
        {rows.map(([label, n, extra]) => (
          <li key={label} className="text-sm">
            <span className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate">{label}</span>
              <span className="shrink-0 tabular-nums">
                <b>{shownCount(n)}</b> <span className="text-xs text-muted">{[base ? shownShare(n, base) : "", extra].filter(Boolean).join(" · ")}</span>
              </span>
            </span>
            <span className="mt-0.5 block h-1.5 rounded-full bg-stone-100">
              <span className="block h-1.5 rounded-full bg-emerald-600" style={{ width: `${Math.round((100 * n) / top)}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const kindName = (id) => `${categoryById(id)?.emoji || ""} ${categoryById(id)?.en || id}`.trim();
const AREA_COLS = "md:grid md:grid-cols-[minmax(0,1fr)_repeat(3,6rem)_minmax(0,11rem)] md:gap-3";

/** One row per shop area: a table on a wide screen, stacked on a phone. */
function Areas({ rows }) {
  const numbers = [["Products opened", "opens"], ["Directions", "directions"], ["Calls", "calls"]];
  return (
    <section className={`${card} space-y-2`} data-testid="behaviour-areas">
      <h2 className="text-base font-bold">By shop area</h2>
      <p className="text-xs text-muted">The area written on each shop, not where the customer is. A phone counts once a day for each product opened, and once a day for each shop’s directions or call. Opens of a product the owner has since removed are not counted.</p>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">No shops with products yet.</p>
      ) : (
        <div>
          <p aria-hidden="true" className={`hidden border-b border-stone-200 pb-1 text-xs font-semibold text-muted ${AREA_COLS}`}>
            <span>Area</span>
            {numbers.map(([label]) => (
              <span key={label} className="text-right">{label}</span>
            ))}
            <span>Opened most</span>
          </p>
          <ul className="divide-y divide-stone-100">
            {rows.map((r) => (
              <li key={r.key} className={`py-2 text-sm md:items-baseline ${AREA_COLS}`}>
                <p className="min-w-0 break-words">
                  <b>{r.label}</b> <span className="text-xs text-muted">{r.shops} shop{r.shops === 1 ? "" : "s"}</span>
                </p>
                <dl className="mt-1 grid grid-cols-3 gap-2 md:contents">
                  {numbers.map(([label, key]) => (
                    <div key={key} className="flex flex-col justify-between md:block md:text-right">
                      <dt className="text-xs text-muted md:sr-only">{label}</dt>
                      <dd className="font-bold tabular-nums">{r[key]}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-1 text-xs text-muted md:mt-0">
                  <span className="md:sr-only">Opened most: </span>
                  {r.top ? kindName(r.top) : "—"}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** What customers do in the Nearby Deals app, as anonymous daily totals. */
export default async function BehaviourPage({ searchParams }) {
  const me = await requirePagePerm("deals");
  const days = (await searchParams)?.days === "28" ? 28 : 7;
  const opts = await getOpts({ fresh: true }); // read first, so the area table uses the same switches
  const [{ counts: c, days: withData, live }, areas] = await Promise.all([behaviourReport({ days }), areaReport({ days })]);
  const phones = c.vis_new + c.vis_ret;
  const kinds = DEAL_CATEGORY_IDS.map((id) => [kindName(id), c[`cat_${id}`], live[id] ? `${live[id]} live` : "none live", live[id] || 0])
    .filter((r) => r[1] || r[3])
    .sort((a, b) => b[1] - a[1] || b[3] - a[3]);
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold">Customer behaviour</h1>
        <nav className="flex gap-1.5" aria-label="Period">
          {[7, 28].map((d) => (
            <Link key={d} href={`/app/admin/deals/behaviour?days=${d}`} className={pill(d === days)} aria-current={d === days ? "true" : undefined}>
              Last {d} days
            </Link>
          ))}
        </nav>
      </div>
      {!opts.feed && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="behaviour-off">
          The totals below are not being counted: the products feed is switched off. Turn it on in <Link href="/app/admin/deals" className="font-semibold underline">Shops &amp; limits</Link> → New options. The “By shop area” table is counted either way.
        </p>
      )}
      <p className="text-sm text-muted">
        Anonymous totals: no names, numbers, places or search words. Each phone counts once a day for each line, so read “250” as 250 phone-days.
        Percentages appear once {MIN_BASE} phones have been counted. {withData === 0 ? "No counts yet." : `${withData} day${withData === 1 ? "" : "s"} of counts in this period.`}
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Block testid="behaviour-funnel" title="From opening the app to going to a shop" note="Where the drop is biggest is what to improve next." base={phones} rows={[
          ["Opened the app", phones],
          ["Scrolled past 10 products", c.dep10],
          ["Scrolled past 30", c.dep30],
          ["Scrolled past 60", c.dep60],
          ["Opened a product", Math.max(c.open_feed, c.open_else)],
          ["Asked for directions or called", Math.max(c.go_feed, c.go_else)],
        ]} />
        <Block title="Who comes" base={phones} rows={[["First time", c.vis_new], ["Came back", c.vis_ret], ["Shared their location", c.loc_on], ["Saved a product", c.act_save], ["Shared a product", c.act_share], ["A search found nothing", c.search_none]]} />
        <Block testid="behaviour-app" title="The app on the phone" note="A phone without the app is asked on every visit. An iPhone never reports an install, so the first line says most." base={phones} rows={[["Opened it from the installed app", c.app_open], ["Asked to install", c.inst_ask], ["Installed it", c.inst_done]]} />
        <Block testid="behaviour-kinds" title="What they open, beside what is listed" note="Many opens and few live products: shops of that kind are worth adding." rows={kinds.length ? kinds.map((r) => [r[0], r[1], r[2]]) : [["Nothing yet", 0]]} />
        <Block title="Price of the products they open" rows={[["Under ₹50", c.pr_lt50], ["₹50 to ₹199", c.pr_50], ["₹200 to ₹999", c.pr_200], ["₹1,000 and more", c.pr_1000]]} />
        <Block title="When they use the app" note="Good times for vendors to add today’s products." rows={[["Morning (5–11)", c.t_am], ["Midday (11–4)", c.t_noon], ["Evening (4–9)", c.t_eve], ["Night (9–5)", c.t_night]]} />
        <Block title="From the products list or elsewhere" rows={[["Opened a product from the feed", c.open_feed], ["Opened one elsewhere", c.open_else], ["Went to a shop after the feed", c.go_feed], ["Went after another screen", c.go_else]]} />
      </div>
      <Areas rows={areas} />
      <p className="text-xs text-muted">These totals can’t tell whether someone bought, or which single product is best. Likes and shares for each product are in Trending.</p>
    </div>
  );
}
