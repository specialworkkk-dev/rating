// "Something is wrong" in the customer app, database side: keeping what customers say, and the admin's list of it.
import { connectDB } from "@/lib/db";
import { listable } from "@/lib/deals";
import { mayCount, phoneId } from "@/lib/crowdLimit";
import { DAY_MS } from "@/lib/crowdLimitCore";
import { hashIp, rateLimit, uncount } from "@/lib/rateLimit";
import { KEEP_REPORT_DAYS, REPORT_KINDS, reportId, reportStatus } from "@/lib/reportCore";
import CustomerReport from "@/models/CustomerReport";
import Deal from "@/models/Deal";
import Shop from "@/models/Shop";

const ONCE = { limit: 1, windowMs: DAY_MS };

/**
 * Keep one report (already checked by cleanReport). Returns true when it was counted; false when there is nothing (more) to keep: the shop or the
 * product has left the app meanwhile, or this phone has said the same today.
 */
export async function saveReport({ slug, kind, deal }, net, d) {
  await connectDB();
  const shop = await Shop.findOne({ slug }).select("status trialEndsAt paidUntil dealsLimit dealsLocation").lean();
  if (!listable(shop)) return false;
  const product = deal ? await Deal.findOne({ _id: deal, shopId: shop._id, hidden: { $ne: true }, endsAt: { $gte: new Date() } }).select("name newPrice oldPrice").lean() : null;
  if (deal && !product) return false;
  const id = reportId(shop._id, deal, kind);
  const mine = `report:${hashIp(`report:${phoneId(d) || net.key}`)}:${id}`;
  if (!(await rateLimit(mine, ONCE)).ok || !(await mayCount("report", net, id))) return false; // (counted before it is saved, so the same tap sent several times at once is one)

  const now = new Date();
  const solved = { $ne: [{ $ifNull: ["$solvedAt", null] }, null] };
  const was = (v) => (v == null ? "$$REMOVE" : { $literal: v });
  // (In one stage, so each part reads the row as it was before: a solved one starts again from 1.)
  const update = [
    {
      $set: {
        shopId: shop._id,
        kind,
        ...(product ? { dealId: product._id, name: { $literal: product.name }, newPrice: was(product.newPrice), oldPrice: was(product.oldPrice) } : {}),
        count: { $cond: [solved, 1, { $add: [{ $ifNull: ["$count", 0] }, 1] }] },
        firstAt: { $cond: [solved, now, { $ifNull: ["$firstAt", now] }] },
        lastAt: now,
        again: { $or: [solved, { $ifNull: ["$again", false] }] },
        solvedAt: "$$REMOVE",
        solvedBy: "$$REMOVE",
        purgeAt: new Date(now.getTime() + KEEP_REPORT_DAYS * DAY_MS),
      },
    },
  ];
  const save = () => CustomerReport.updateOne({ _id: id }, update, { upsert: true, updatePipeline: true });
  try {
    await save().catch((err) => (err?.code === 11000 ? save() : Promise.reject(err))); // two first ones at the same moment: the second is added
  } catch (err) {
    await uncount(mine, ONCE); // not saved: the customer's next try must count
    throw err;
  }
  return true;
}

const OPEN = { solvedAt: null };
const SOLVED = { solvedAt: { $ne: null } };
const lately = () => ({ lastAt: { $gt: new Date(Date.now() - KEEP_REPORT_DAYS * DAY_MS) } });

/** How many things customers say are wrong and are not solved. Never throws. */
export async function openReports() {
  try {
    await connectDB();
    return await CustomerReport.countDocuments({ ...lately(), ...OPEN });
  } catch {
    return 0;
  }
}

/** One page of the admin's list. `show`: open | solved. */
export async function reportList({ show = "open", kind = "", page = 1, pageSize = 20 } = {}) {
  await connectDB();
  const base = lately();
  const mine = { ...base, ...(show === "solved" ? SOLVED : OPEN) };
  const [open, solved, byKind] = await Promise.all([
    CustomerReport.countDocuments({ ...base, ...OPEN }),
    CustomerReport.countDocuments({ ...base, ...SOLVED }),
    CustomerReport.aggregate([{ $match: mine }, { $group: { _id: "$kind", n: { $sum: 1 } } }]),
  ]);
  const kinds = Object.fromEntries(byKind.map((k) => [k._id, k.n]));
  const total = kind ? kinds[kind] || 0 : show === "solved" ? solved : open;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const at = Math.min(Math.max(1, page), pages);
  const rows = await CustomerReport.find({ ...mine, ...(kind ? { kind } : {}) }).sort({ lastAt: -1, _id: 1 }).skip((at - 1) * pageSize).limit(pageSize).lean();
  const [shops, deals] = await Promise.all([
    Shop.find({ _id: { $in: rows.map((r) => r.shopId) } }).select("name slug publicPhone status trialEndsAt paidUntil dealsLimit dealsLocation dealsHours").lean(),
    Deal.find({ _id: { $in: rows.map((r) => r.dealId).filter(Boolean) } }).select("name newPrice endsAt hidden").lean(),
  ]);
  const shopOf = new Map(shops.map((s) => [String(s._id), s]));
  const dealOf = new Map(deals.map((d) => [String(d._id), d]));
  const iso = (d) => (d ? new Date(d).toISOString() : null);
  return {
    open, solved, total, page: at, pages, pageSize, kinds,
    rows: rows.map((r) => {
      const s = shopOf.get(String(r.shopId));
      const d = r.dealId ? dealOf.get(String(r.dealId)) : null;
      const at = s?.dealsLocation;
      const h = s?.dealsHours;
      return {
        id: r._id, kind: r.kind, count: r.count || 0, firstAt: iso(r.firstAt), lastAt: iso(r.lastAt), solvedAt: iso(r.solvedAt), solvedBy: r.solvedBy || "", status: reportStatus(r),
        shop: s ? { id: String(s._id), name: s.name, slug: s.slug, area: at?.area || "", phone: s.publicPhone || "", live: listable(s), lat: at?.lat ?? null, lng: at?.lng ?? null, hours: h?.open && h?.close ? { o: h.open, c: h.close, x: Number.isInteger(h.closedDay) ? h.closedDay : null } : null } : null,
        product: REPORT_KINDS[r.kind]?.deal ? { name: r.name || "", price: r.newPrice ?? null, oldPrice: r.oldPrice ?? null, now: !d ? "deleted" : d.hidden ? "hidden" : d.endsAt < new Date() ? "ended" : "live", nowName: d?.name || "", nowPrice: d?.newPrice ?? null } : null,
      };
    }),
  };
}

/** Mark one report as solved, or open it again. Returns how many changed. */
export async function markReport(id, solved, by) {
  await connectDB();
  const r = solved
    ? await CustomerReport.updateOne({ _id: id, ...OPEN }, { $set: { solvedAt: new Date(), solvedBy: by }, $unset: { again: 1 } })
    : await CustomerReport.updateOne({ _id: id }, { $unset: { solvedAt: 1, solvedBy: 1 } });
  return r.modifiedCount;
}
