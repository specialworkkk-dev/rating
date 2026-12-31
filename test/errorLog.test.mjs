import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { appOf, cleanError, cleanPath, errorKey, errorStatus, fromLogLine, isNoise, scrub } from "../lib/errorLogCore.js";

test("nothing about a person and no secret is kept in an error", () => {
  assert.equal(scrub("call +91 98765 43210 or 9876543210"), "call [number] or [number]");
  assert.equal(scrub("mail ramesh.p@mail.co.in failed"), "mail [email] failed");
  assert.equal(scrub("mongodb+srv://user:pass@cluster0.x.mongodb.net/db timed out"), "[address] timed out");
  assert.equal(scrub("GET https://a.test/p?token=abc#x failed"), "GET https://a.test/p failed");
  assert.equal(scrub('E11000 duplicate key error dup key: { email: "a@b.com" }'), "E11000 duplicate key error dup key: {…}");
  assert.equal(scrub('Unexpected token, "રમેશ ની દુકાન" is not valid JSON'), 'Unexpected token, "…" is not valid JSON');
  assert.equal(scrub("Bearer abc.def-123"), "Bearer [key]");
  assert.ok(!scrub("key sk1234567890abcdefghijklmnopqrstuv end").includes("1234567890"));
  assert.equal(scrub("Cannot read properties of undefined (reading 'name')"), "Cannot read properties of undefined (reading 'name')", "what the developer needs stays");
  assert.ok(scrub("x ".repeat(9000)).length <= 300);
});

test("a page is kept without the shop's name, ids or a search", () => {
  assert.equal(cleanPath("/nearby/shop/raju-chaat?q=x"), "/nearby/shop/[shop]");
  assert.equal(cleanPath("/deals/raju-chaat/boost"), "/deals/[shop]/boost");
  assert.equal(cleanPath("/r/raju"), "/r/[shop]");
  assert.equal(cleanPath("/app/admin/shops/65a1b2c3d4e5f6a7b8c9d0e1"), "/app/admin/shops/[id]");
  assert.equal(cleanPath("/api/deals/[slug]/qr"), "/api/deals/[slug]/qr");
});

test("each address belongs to the right app", () => {
  for (const [p, app] of [["/nearby", "customer"], ["/api/nearby/react", "customer"], ["/deals/x", "lari"], ["/api/deals-access/login", "lari"], ["/app/admin/deals", "admin"], ["/api/admin/shops", "admin"], ["/app/dashboard", "owner"], ["/app/login", "owner"], ["/api/dashboard/deals", "owner"], ["/r/x", "rating"], ["/api/rating", "rating"], ["/api/cron/cleanup", "job"], ["/", "other"], ["/app/nearby/shop/[slug]", "customer"], ["/app/app/admin/page", "admin"]]) assert.equal(appOf(p), app, p);
});

test("the same error with other numbers is one row, another place or another error is not", () => {
  const e = (message, where = "/nearby") => errorKey({ kind: "phone", where, message });
  assert.equal(e("Timeout after 1200 ms"), e("Timeout after 3400 ms"));
  assert.equal(e('Bad "a"'), e('Bad "b"'));
  assert.notEqual(e("Bad"), e("Worse"));
  assert.notEqual(e("Bad"), e("Bad", "/deals"));
});

test("a lost connection, an extension or a new version is not an error of the app", () => {
  for (const m of ["Failed to fetch", "TypeError: Load failed", "Script error.", "ResizeObserver loop limit exceeded", "NEXT_REDIRECT;replace;/x", "Loading chunk 12 failed.", "The operation was aborted.", ""]) assert.ok(isNoise(m), m);
  assert.ok(isNoise("x is undefined", "at chrome-extension://abc/x.js"));
  assert.ok(!isNoise("Cannot read properties of null"));
  assert.equal(cleanError({ kind: "phone", where: "/nearby", message: "Failed to fetch" }), null);
  assert.equal(cleanError({ kind: "odd", where: "/deals/x", message: "Oops" }).app, "lari");
});

test("our own log lines are understood, others are left alone", () => {
  assert.deepEqual(fromLogLine(["[deals] photo upload failed:", "timeout"]), { tag: "deals", message: "photo upload failed: timeout", stack: "" });
  assert.equal(fromLogLine(["[auth]", new Error("bad key")]).message, "bad key");
  assert.equal(fromLogLine(["something else"]), null);
  assert.equal(fromLogLine([new Error("x")]), null);
});

test("new, solved, came back", () => {
  assert.equal(errorStatus({}), "new");
  assert.equal(errorStatus({ solvedAt: new Date() }), "solved");
  assert.equal(errorStatus({ cameBack: true }), "back");
});

test("the rating page does not load the error watcher", () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  for (const p of ["app/layout.jsx", "app/r/[slug]/page.jsx"]) assert.ok(!read(p).includes("ErrorWatch"), p);
  for (const p of ["app/nearby/layout.jsx", "app/deals/[slug]/layout.jsx", "app/app/dashboard/layout.jsx", "app/app/admin/layout.jsx"]) assert.ok(read(p).includes("<ErrorWatch />"), p);
});
