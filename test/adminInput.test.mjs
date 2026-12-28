import assert from "node:assert/strict";
import test from "node:test";
import { cleanPhone, cleanPhoneNative } from "../lib/phone.js";
import { parseShopInput } from "../lib/shopInput.js";

test("a date typed in the admin's date box means the end of that day in India", () => {
  const { data } = parseShopInput({ paidUntil: "2026-12-31", trialEndsAt: "2027-01-05" }, { partial: true });
  assert.equal(data.paidUntil.toISOString(), "2026-12-31T18:29:59.999Z"); // 23:59:59 IST
  assert.equal(data.paidUntil.toISOString().slice(0, 10), "2026-12-31"); // the date box shows the same day again
  assert.equal(data.trialEndsAt.toISOString().slice(0, 10), "2027-01-05");
});

test("a blank date clears it, a full timestamp is kept, nonsense is refused", () => {
  assert.equal(parseShopInput({ paidUntil: "" }, { partial: true }).data.paidUntil, null);
  assert.equal(parseShopInput({ paidUntil: "2026-12-31T10:00:00.000Z" }, { partial: true }).data.paidUntil.toISOString(), "2026-12-31T10:00:00.000Z");
  assert.match(parseShopInput({ paidUntil: "2026-13-45" }, { partial: true }).error, /Invalid date/);
});

test("Indian mobile numbers typed the usual different ways all become +91 xxxxx xxxxx", () => {
  for (const x of ["98765 43210", "+91 98765 43210", "0091 98765 43210", "098765 43210", "+91 0 98765 43210", "91-9876543210"]) {
    assert.equal(cleanPhone(x).value, "+91 98765 43210", x);
  }
  assert.equal(cleanPhone("079 26589412").value, "07926589412"); // a landline with its city code stays as typed
  assert.equal(cleanPhone("+1 415 555 2671").value, "+14155552671");
  assert.ok(cleanPhone("12345").error);
});

test("on the products-only screens a mobile number typed with Hindi or Gujarati digits is read like any other, while the rating forms keep the strict cleaner", () => {
  assert.equal(cleanPhoneNative("९८७६५ ४३२१०").value, "+91 98765 43210");
  assert.equal(cleanPhoneNative("૯૮૭૬૫ ૪૩૨૧૦").value, "+91 98765 43210");
  assert.equal(cleanPhoneNative("+૯૧ ૯૮૭૬૫૪૩૨૧૦").value, "+91 98765 43210");
  assert.ok(cleanPhone("૯૮૭૬૫ ૪૩૨૧૦").error); // the plain cleaner (feedback, offers) is exactly as before
});
