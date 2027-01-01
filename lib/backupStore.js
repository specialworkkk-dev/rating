// Backups: the file itself (the same for the download button and the automatic one), and the automatic one that is stored every night.
import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { createGzip } from "node:zlib";
import mongoose from "mongoose";
import { revalidateTag } from "next/cache";
import { backupKey, collectionsFor, looksEmptied, oldBackups, parseBackupKey, RAW } from "@/lib/backup";
import { backupBucket } from "@/lib/backupBucket";
import { connectDB } from "@/lib/db";
import { listImages, r2Request } from "@/lib/imageStore";
import { SERVICES_TAG } from "@/lib/services";
import ServiceSetting from "@/models/ServiceSetting";

const { EJSON } = mongoose.mongo.BSON;
const BATCH = 1000;
const MAX_BYTES = 400 * 1024 * 1024; // compressed: more doesn't fit in the memory of the job
const RAW_MAX = 300_000; // with more raw records than this the automatic backup leaves them out, else it could not finish in time

/** Compact lines, a batch at a time, so memory stays small. `counts` is filled in. The last line says the file is complete. */
export async function* backupText({ type, now, counts, deadline = Infinity }) {
  const db = mongoose.connection.db;
  const names = collectionsFor(type);
  yield JSON.stringify({ meta: { app: "review-booster", type, createdAt: now.toISOString(), database: db.databaseName, collections: names } }) + "\n";
  for (const name of names) {
    const cursor = db.collection(name).find({}, { batchSize: BATCH });
    try {
      let lines = [];
      for await (const d of cursor) {
        lines.push(EJSON.stringify({ c: name, d }, { relaxed: false }));
        if (lines.length < BATCH) continue;
        if (Date.now() > deadline) throw new Error("There was not enough time to read the whole database");
        counts[name] = (counts[name] || 0) + lines.length;
        yield lines.join("\n") + "\n";
        lines = [];
      }
      if (lines.length) {
        counts[name] = (counts[name] || 0) + lines.length;
        yield lines.join("\n") + "\n";
      }
    } finally {
      await cursor.close().catch(() => {});
    }
  }
  yield JSON.stringify({ end: true, counts }) + "\n";
}

/** Remember a finished backup for the Services page, so its reminder goes away. */
export async function noteBackup(set) {
  await ServiceSetting.updateOne({ _id: "mongodb" }, set, { upsert: true });
  revalidateTag(SERVICES_TAG, { expire: 0 });
}

const ready = () => {
  const c = backupBucket();
  if (c?.problem) throw new Error(c.problem);
  return c;
};

/**
 * Makes a backup, stores it in the private bucket, checks that it arrived whole, and only then deletes the ones that are too old.
 * When most shops are gone it deletes nothing, night after night, until the admin says it is right (`accept`, which counts only after that warning was given).
 * Returns { status: "off" }, { status: "ok", ... } or { status: "error", error }.
 */
export async function storeBackup({ budgetMs = 45_000, accept = false } = {}) {
  if (!backupBucket()) return { status: "off" };
  await connectDB();
  const now = new Date();
  try {
    const c = ready();
    const db = mongoose.connection.db;
    const raw = (await Promise.all(RAW.map((n) => db.collection(n).estimatedDocumentCount()))).reduce((a, b) => a + b, 0);
    const type = raw > RAW_MAX ? "essential" : "full";
    const counts = {};
    const gzip = Readable.from(backupText({ type, now, counts, deadline: now.getTime() + budgetMs })).compose(createGzip());
    const parts = [];
    let size = 0;
    for await (const p of gzip) {
      size += p.length;
      if (size > MAX_BYTES) throw new Error("The backup is too big to make here");
      parts.push(p);
    }
    const key = backupKey(now, type, randomBytes(12).toString("hex"));
    await r2Request("PUT", key, Buffer.concat(parts), "application/gzip", null, "no-store", c); // (its checksum is sent along: a damaged file is refused)
    const files = await listImages("backups/", c);
    if (files.find((f) => f.key === key)?.size !== size) throw new Error("The backup did not arrive whole in the storage");

    const shops = counts.shops || 0;
    const known = await ServiceSetting.findById("mongodb").select("lastAuto autoError").lean();
    const before = known?.lastAuto?.shops ?? null; // null: never written, or the whole database was emptied
    const fewer = before === null ? shops === 0 && files.length > 1 : looksEmptied(before, shops);
    const emptied = fewer && !(accept && known?.autoError?.emptied);
    let deleted = 0;
    if (!emptied)
      for (const k of oldBackups(files.map((f) => f.key))) {
        try {
          await r2Request("DELETE", k, null, null, null, null, c);
          deleted += 1;
        } catch (err) {
          console.error("[backup] an old backup could not be deleted, the next night tries again:", err?.message);
        }
      }
    const warning = emptied ? `This backup has only ${shops} shops, ${before === null ? "but there are older backups" : `the one before had ${before}`}. No old backup was deleted. If this is right, press “Back up now”.` : null;
    if (warning) console.error("[backup] far fewer shops than in the last backup, so no old backup was deleted");
    await noteBackup({ $set: { lastBackup: { at: now, type, counts, auto: true }, lastAuto: { at: now, type, size, shops: emptied ? before ?? undefined : shops, key }, ...(warning ? { autoError: { at: now, text: warning, emptied: true } } : {}) }, ...(warning ? {} : { $unset: { autoError: "" } }) });
    return { status: "ok", type, size, shops, stored: files.length - deleted, deleted, warning };
  } catch (err) {
    const error = String(err?.message || err).slice(0, 300);
    console.error("[backup] the automatic backup failed:", error);
    await noteBackup({ $set: { autoError: { at: now, text: error } } }).catch(() => {});
    return { status: "error", error };
  }
}

/** The stored backups, newest first: [{ key, day, time, type, size }]. */
export async function storedBackups() {
  const c = ready();
  if (!c) return [];
  return (await listImages("backups/", c))
    .map((f) => ({ ...parseBackupKey(f.key), size: f.size }))
    .filter((f) => f.key)
    .sort((a, b) => (a.key < b.key ? 1 : -1));
}

/** One stored backup as a stream, or null for a name that isn't one. */
export async function openBackup(key) {
  const f = parseBackupKey(key);
  const c = f && ready();
  return c ? { name: `review-booster-${f.type}-backup-${f.day}-${f.time}.ndjson.gz`, body: (await r2Request("GET", key, null, null, null, null, c)).body } : null;
}
