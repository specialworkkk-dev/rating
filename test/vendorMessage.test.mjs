import assert from "node:assert/strict";
import test from "node:test";
import { vendorMessage, VENDOR_LANGS, whatsappDigits, whatsappLink } from "../lib/vendorMessage.js";

const base = { shopName: "Sitaram Sabji", link: "https://x.test/deals/sitaram", password: "407186", help: "+91 98765 43210" };

test("the message has the link, the password and the help number, in every language", () => {
  for (const { id } of VENDOR_LANGS) {
    const m = vendorMessage({ lang: id, ...base });
    for (const must of ["Sitaram Sabji", "https://x.test/deals/sitaram", "407186", "+91 98765 43210"]) assert.ok(m.includes(must), `${id}: ${must}`);
    assert.ok(!m.includes("{"), `${id}: no unfilled word`);
  }
  assert.match(vendorMessage({ lang: "gu", ...base }), /પાસવર્ડ/);
  assert.match(vendorMessage({ lang: "hi", ...base }), /पासवर्ड/);
});

test("without a help number the last line is left out", () => {
  assert.ok(!vendorMessage({ lang: "en", ...base, help: "" }).includes("call:"));
});

test("an unknown language falls back to Gujarati", () => {
  assert.equal(vendorMessage({ lang: "xx", ...base }), vendorMessage({ lang: "gu", ...base }));
});

test("WhatsApp links go to the vendor's number when it is a real Indian mobile", () => {
  assert.equal(whatsappDigits("+91 98765 43210"), "919876543210");
  assert.equal(whatsappDigits("98765 43210"), "919876543210");
  assert.equal(whatsappDigits("079 26589412"), "");
  assert.equal(whatsappDigits(""), "");
  assert.ok(whatsappLink("98765 43210", "hi there").startsWith("https://wa.me/919876543210?text=hi%20there"));
  assert.ok(whatsappLink("", "x").startsWith("https://wa.me/?text="));
});
