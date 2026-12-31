import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { backupKey, ESSENTIAL, LEFT_OUT, looksEmptied, oldBackups, parseBackupKey, RAW } from "../lib/backup.js";
import { backupBucket } from "../lib/backupBucket.js";

const R = "a".repeat(24);
const key = (day, time = "0430") => `backups/${day}-${time}-full-${R}.ndjson.gz`;
const dayAt = (n) => new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10);

test("every collection is in the backup, or left out on purpose", async () => {
  const dir = new URL("../models/", import.meta.url);
  const names = [];
  for (const f of fs.readdirSync(dir)) names.push((await import(new URL(f, dir))).default.collection.name);
  const lists = [...ESSENTIAL, ...RAW, ...LEFT_OUT];
  assert.deepEqual(names.filter((n) => !lists.includes(n)), [], "add the new collection to a list in lib/backup.js");
  assert.deepEqual(lists.filter((n) => !names.includes(n)), [], "no such collection");
  assert.equal(new Set(lists).size, lists.length);
});

test("a stored backup is named by the India day, and only such names are accepted", () => {
  const k = backupKey(new Date("2027-01-04T23:02:00Z"), "full", R);
  assert.equal(k, `backups/2027-01-05-0432-full-${R}.ndjson.gz`);
  assert.equal(parseBackupKey(k).day, "2027-01-05");
  for (const bad of [null, "", "deals/x.jpg", `backups/../${k}`, `${k}/x`, k.replace(R, "short")]) assert.equal(parseBackupKey(bad), null);
});

test("night after night: always the last 7 days and one of each of 4 earlier weeks", () => {
  let files = ["backups/readme.txt"];
  for (let n = 0; n < 120; n++) {
    files.push(key(dayAt(n)));
    const old = oldBackups(files);
    files = files.filter((f) => !old.includes(f));
    for (let i = 0; i < Math.min(7, n + 1); i++) assert.ok(files.includes(key(dayAt(n - i))), `day ${n} keeps ${i} days back`);
    assert.ok(files.length <= 12);
    if (n > 40) {
      assert.equal(files.length, 12);
      const oldest = files.filter((f) => f.includes("20")).sort()[0].slice(8, 18);
      const back = (Date.parse(dayAt(n)) - Date.parse(oldest)) / 864e5;
      assert.ok(back >= 27 && back <= 41, `oldest is ${back} days back`);
    }
  }
  assert.ok(files.includes("backups/readme.txt"), "a file with another name is never touched");
});

test("two on one day: the newer stays; when backups stop, nothing old goes", () => {
  assert.deepEqual(oldBackups([key("2027-01-05", "0430"), key("2027-01-05", "1200")]), [key("2027-01-05", "0430")]);
  assert.deepEqual(oldBackups([key("2025-01-05"), key("2025-01-06")]), []);
  assert.equal(looksEmptied(50, 0), true);
  assert.equal(looksEmptied(50, 49), false);
  assert.equal(looksEmptied(0, 0), false);
});

test("backups never go to the public photo bucket", () => {
  const old = { ...process.env };
  try {
    for (const k of Object.keys(process.env)) if (k.startsWith("R2_")) delete process.env[k];
    assert.equal(backupBucket(), null);
    Object.assign(process.env, { R2_ACCOUNT_ID: "a", R2_ACCESS_KEY_ID: "k", R2_SECRET_ACCESS_KEY: "s", R2_BUCKET: "photos", R2_BACKUP_BUCKET: "photos" });
    assert.match(backupBucket().problem, /photo bucket/);
    process.env.R2_BACKUP_BUCKET = "private";
    assert.equal(backupBucket().bucket, "private");
    process.env.R2_BACKUP_ACCESS_KEY_ID = "only-half";
    assert.ok(backupBucket().problem);
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in old)) delete process.env[k];
    Object.assign(process.env, old);
  }
});
