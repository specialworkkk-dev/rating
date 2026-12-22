import assert from "node:assert/strict";
import test from "node:test";
import { inflateRawSync } from "node:zlib";
import { billingState, shopsWorkbook } from "../lib/shopExport.js";
import { colName, excelDay } from "../lib/xlsx.js";

/** Reads the files out of a zip (using its central directory), checking each one's size. */
function unzip(buf) {
  const out = {};
  let end = buf.length - 22;
  assert.equal(buf.readUInt32LE(end), 0x06054b50, "zip end record");
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    const dataAt = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = inflateRawSync(buf.subarray(dataAt, dataAt + buf.readUInt32LE(p + 20)));
    assert.equal(data.length, size, `${name} size`);
    out[name] = data.toString("utf8");
    p += 46 + nameLen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return out;
}

const NOW = new Date("2026-12-22T06:00:00Z");
const shop = (o) => ({
  name: "Gupta Store",
  slug: "gupta",
  status: "active",
  live: true,
  paidUntil: "2027-01-01T18:30:00.000Z",
  trialEndsAt: null,
  totalPrice: 698,
  offersEnabled: true,
  addonLabels: ["Spin & Win"],
  dealsLimit: 5,
  contact: { name: "Ramesh", phone: "+91 98250 00001", phone2: "", notes: "Pays by UPI" },
  owner: { name: "Gupta", email: "g@test.dev" },
  createdAt: "2026-11-01T05:00:00.000Z",
  activity: { ratings: 12, scans: 40, googleClicks: 9, unread: 2 },
  googlePlaceId: "abc",
  termsAgreed: true,
  ...o,
});

test("billing state matches the admin list", () => {
  assert.equal(billingState(shop({})), "Paid");
  assert.equal(billingState(shop({ status: "trial" })), "Trial");
  assert.equal(billingState(shop({ live: false })), "Payment due");
  assert.equal(billingState(shop({ status: "paused", live: false })), "Paused");
});

test("excel day numbers and column letters", () => {
  assert.equal(excelDay("2026-12-22T06:00:00Z"), 46378); // 22 Dec 2026
  assert.equal(excelDay("2026-12-22T19:00:00Z"), 46379); // already the next day in India
  assert.equal(excelDay(null), null);
  assert.equal(colName(0), "A");
  assert.equal(colName(25), "Z");
  assert.equal(colName(26), "AA");
});

test("the workbook is a valid xlsx with one row per shop, in order, with text kept as text", () => {
  const file = shopsWorkbook([shop({}), shop({ name: "=HYPERLINK(\"x\")  & <b>", slug: "evil", contact: { name: "", phone: "0098250", phone2: "", notes: "" }, owner: null, status: "paused", live: false })], { site: "https://app.example", now: NOW });
  assert.equal(file.subarray(0, 2).toString(), "PK");
  const f = unzip(file);
  for (const n of ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml"]) assert.ok(f[n], n);
  const sheet = f["xl/worksheets/sheet1.xml"];
  assert.match(sheet, /<dimension ref="A1:V3"\/>/);
  assert.match(sheet, /Gupta Store/);
  assert.ok(sheet.indexOf("Gupta Store") < sheet.indexOf("HYPERLINK"), "newest first order kept");
  assert.match(sheet, /<t xml:space="preserve">=HYPERLINK\(&quot;x&quot;\)  &amp; &lt;b&gt;<\/t>/, "stored as escaped plain text, never a formula");
  assert.doesNotMatch(sheet, /<f>/);
  assert.match(sheet, /https:\/\/app\.example\/r\/gupta/);
  assert.match(sheet, /<t xml:space="preserve">0098250<\/t>/, "phone numbers stay text, leading zeros kept");
  assert.match(sheet, /Offers, Spin &amp; Win/);
  // paid until 2 Jan 2027 (IST) = 11 days after 22 Dec 2026
  assert.match(sheet, /<c r="E2" s="0"><v>11<\/v><\/c>/);
  assert.match(sheet, /<c r="F2" s="3"><v>698<\/v><\/c>/);
  assert.doesNotMatch(sheet, /<c r="E3"/, "no days left for a paused shop");
});

test("an empty list still gives a valid file with only the header", () => {
  const f = unzip(shopsWorkbook([], { now: NOW }));
  assert.match(f["xl/worksheets/sheet1.xml"], /<dimension ref="A1:V1"\/>/);
});

test("characters XML cannot hold are dropped, and very long text is cut to Excel's cell limit", () => {
  const f = unzip(shopsWorkbook([{ name: "Bad\uFFFE\uFFFFname\u0001", slug: "bad", status: "trial", live: true, totalPrice: 499, contact: { notes: "x".repeat(40000) }, activity: {} }], { now: NOW }));
  const sheet = f["xl/worksheets/sheet1.xml"];
  assert.doesNotMatch(sheet, /[\uFFFE\uFFFF\u0001]/);
  assert.match(sheet, /Badname/);
  assert.ok(!sheet.includes("x".repeat(32768)));
});
