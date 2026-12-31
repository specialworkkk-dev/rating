// Keeping the app's errors for the admin (Admin → Services → Errors). Whatever goes wrong in here is swallowed: writing an error down must never cause another.
import { createHash } from "node:crypto";
import { connectDB } from "@/lib/db";
import { cleanError, errorKey, errorStatus, KEEP_ERROR_DAYS } from "@/lib/errorLogCore";
import ErrorLog from "@/models/ErrorLog";

const EVERY_MS = 5_000; // the same error is written at most this often by one server; the times in between are added to the next write
const MAX_KINDS = 1000; // different errors kept at once, so nobody can fill the database with made-up ones
const WAIT_MS = 3_000;
const version = () => String(process.env.NEXT_PUBLIC_BUILD_ID || "dev").slice(0, 7);

const recent = new Map(); // id -> { at, more }
let full = { until: 0, yes: false };

async function isFull() {
  if (full.until < Date.now()) full = { until: Date.now() + 60_000, yes: (await ErrorLog.estimatedDocumentCount()) >= MAX_KINDS };
  return full.yes;
}

async function write(id, e, times) {
  await connectDB();
  if ((await isFull()) && !(await ErrorLog.exists({ _id: id }))) return;
  const now = new Date();
  const again = { $and: [{ $ne: [{ $ifNull: ["$solvedAt", null] }, null] }, { $lt: ["$solvedAt", now] }] };
  const update = [
    {
      $set: {
        ...Object.fromEntries(Object.entries(e).map(([k, v]) => [k, { $literal: v }])),
        count: { $add: [{ $ifNull: ["$count", 0] }, times] },
        firstAt: { $ifNull: ["$firstAt", now] },
        lastAt: now,
        version: version(),
        purgeAt: new Date(now.getTime() + KEEP_ERROR_DAYS * 86400e3),
        cameBack: { $or: [{ $ifNull: ["$cameBack", false] }, again] },
        solvedAt: { $cond: [again, "$$REMOVE", "$solvedAt"] },
      },
    },
  ];
  const save = () => ErrorLog.updateOne({ _id: id }, update, { upsert: true, updatePipeline: true });
  await save().catch((err) => (err?.code === 11000 ? save() : Promise.reject(err)));
}

/** Keep one error: { kind, app?, where, message, stack }. Never throws and never takes longer than a few seconds. */
export async function recordError(raw) {
  try {
    if (!process.env.MONGODB_URI) return;
    const e = cleanError(raw);
    if (!e) return;
    const id = createHash("sha256").update(errorKey(e)).digest("base64url").slice(0, 22);
    const last = recent.get(id);
    if (last && Date.now() - last.at < EVERY_MS) return void (last.more += 1);
    const times = 1 + (last?.more || 0);
    if (recent.size > 500) recent.clear();
    recent.set(id, { at: Date.now(), more: 0 });
    let timer;
    await Promise.race([write(id, e, times).catch(() => {}), new Promise((r) => (timer = setTimeout(r, WAIT_MS)))]).finally(() => clearTimeout(timer));
  } catch {
    /* see above */
  }
}

const seenLately = () => ({ lastAt: { $gt: new Date(Date.now() - KEEP_ERROR_DAYS * 86400e3) } });
const OPEN = { solvedAt: null };

/** How many errors are not solved. Never throws. */
export async function openErrors() {
  try {
    await connectDB();
    return await ErrorLog.countDocuments({ ...seenLately(), ...OPEN });
  } catch {
    return 0;
  }
}

/** One page of the list. `show`: open | solved. */
export async function errorList({ show = "open", app = "", page = 1, pageSize = 20 } = {}) {
  await connectDB();
  const base = seenLately();
  const mine = show === "solved" ? { solvedAt: { $ne: null } } : OPEN;
  const match = { ...base, ...mine, ...(app ? { app } : {}) };
  const [total, open, solved, apps] = await Promise.all([
    ErrorLog.countDocuments(match),
    ErrorLog.countDocuments({ ...base, ...OPEN }),
    ErrorLog.countDocuments({ ...base, solvedAt: { $ne: null } }),
    ErrorLog.aggregate([{ $match: { ...base, ...mine } }, { $group: { _id: "$app", n: { $sum: 1 } } }]),
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const at = Math.min(Math.max(1, page), pages);
  const rows = await ErrorLog.find(match).sort({ lastAt: -1, _id: 1 }).skip((at - 1) * pageSize).limit(pageSize).lean();
  const iso = (d) => (d ? new Date(d).toISOString() : null);
  return {
    total, open, solved, page: at, pages, pageSize,
    apps: Object.fromEntries(apps.map((a) => [a._id, a.n])),
    rows: rows.map((e) => ({ id: e._id, kind: e.kind, app: e.app, where: e.where, message: e.message, stack: e.stack || "", count: e.count || 0, firstAt: iso(e.firstAt), lastAt: iso(e.lastAt), version: e.version || "", solvedAt: iso(e.solvedAt), solvedBy: e.solvedBy || "", status: errorStatus(e) })),
  };
}

/** Mark one error (or, without an id, every open one last seen before `before`) as solved, or open it again. Returns how many changed. */
export async function markErrors({ id, solved, before }, by) {
  await connectDB();
  const change = solved ? { $set: { solvedAt: new Date(), solvedBy: by }, $unset: { cameBack: 1 } } : { $unset: { solvedAt: 1, solvedBy: 1 } };
  const r = id ? await ErrorLog.updateOne({ _id: id }, change) : await ErrorLog.updateMany({ ...OPEN, lastAt: { $lte: before } }, change);
  return r.modifiedCount;
}
