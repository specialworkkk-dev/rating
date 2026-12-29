import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cleanDeal, cleanLocation, typedPriceBox, workOutPrices } from "../lib/dealsCore.js";
import { cleanHours } from "../lib/dealsHours.js";
import { OWNER_ERROR_KEYS, ownerError } from "../lib/ownerErrors.js";
import { tr } from "../lib/ownerLang.js";
import { cleanPhoneNative } from "../lib/phone.js";
import { cleanLandmark } from "../lib/walkCore.js";

const ROUTES = ["route.js", "[id]/route.js", "image/route.js", "shop-photo/route.js", "entrance-photo/route.js", "location/route.js", "phone/route.js", "hours/route.js", "landmark/route.js"];

test("every word an owner error can ask for exists in all three languages", () => {
  for (const lang of ["en", "hi", "gu"]) for (const key of OWNER_ERROR_KEYS) assert.ok(tr(lang)[key], `${lang} ${key}`);
});

test("every refusal the product APIs write out has its own words", () => {
  const w = tr("hi");
  const messages = ROUTES.flatMap((f) => [...readFileSync(new URL(`../app/api/dashboard/deals/${f}`, import.meta.url), "utf8").matchAll(/(?:bad\(|error: )(["`])((?:(?!\1).)+)\1/g)].map((m) => m[2].replace(/\$\{[^}]*\?[^}]*\}/g, "s").replace(/\$\{[^}]*\}/g, "3")));
  assert.ok(messages.length > 20, "the messages were found");
  for (const m of messages) assert.ok(ownerError(m, w), m);
});

test("the refusals from the shared checks have their own words too", () => {
  const w = tr("gu");
  const day = new Date("2026-03-10T06:00:00Z");
  const errors = [
    cleanDeal({ name: "" }, day, 7),
    cleanDeal({ name: "Kakdi", newPrice: "10", category: "nope", endsOn: "2026-03-11" }, day, 7),
    cleanDeal({ name: "Kakdi", newPrice: "10", endsOn: "" }, day, 7),
    cleanDeal({ name: "Kakdi", newPrice: "10", endsOn: "2026-03-01" }, day, 7),
    cleanDeal({ name: "Kakdi", newPrice: "10", endsOn: "2026-05-01" }, day, 7),
    workOutPrices({ oldPrice: "abc" }),
    workOutPrices({ percent: "99" }),
    workOutPrices({ newPrice: "0" }),
    workOutPrices({}),
    workOutPrices({ oldPrice: "10", newPrice: "20" }),
    cleanLocation({ lat: 1, lng: 1, area: "Satellite" }),
    cleanLocation({ lat: 23, lng: 72, area: "" }),
    cleanPhoneNative("12ab"),
    cleanPhoneNative("123"),
    cleanHours({ open: "09:00", close: "" }),
    cleanHours({ open: "09:00", close: "09:00" }),
    cleanLandmark("x".repeat(200)),
  ].map((r) => r.error);
  for (const m of errors) assert.ok(m && ownerError(m, w), String(m));
  assert.match(ownerError("A product can stay listed for at most 7 days. You can add it again later.", w), /7/);
  assert.equal(ownerError("Something new", w), null);
});

test("typing a % off or a new price replaces the other one when there is an old price", () => {
  const was = { oldPrice: "100", newPrice: "70", percent: "" };
  assert.deepEqual(typedPriceBox(was, "percent", "50"), { oldPrice: "100", newPrice: "", percent: "50" });
  assert.equal(workOutPrices(typedPriceBox(was, "percent", "50")).newPrice, 50);
  assert.deepEqual(typedPriceBox({ oldPrice: "100", newPrice: "", percent: "50" }, "newPrice", "80"), { oldPrice: "100", newPrice: "80", percent: "" });
  // without an old price the two say different things and both stay
  assert.deepEqual(typedPriceBox({ oldPrice: "", newPrice: "70", percent: "" }, "percent", "30"), { oldPrice: "", newPrice: "70", percent: "30" });
  // emptying a box empties only that box
  assert.equal(typedPriceBox(was, "percent", "").newPrice, "70");
  assert.deepEqual(typedPriceBox({ oldPrice: "", newPrice: "70", percent: "30" }, "oldPrice", "200"), { oldPrice: "200", newPrice: "70", percent: "" }); // the old price typed last: the % is worked out again
});
