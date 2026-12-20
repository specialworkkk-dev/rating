import assert from "node:assert/strict";
import test from "node:test";
import { imageMatches, sniffImage } from "../lib/imageSniff.js";
import { isPushServiceUrl } from "../lib/pushHosts.js";
import { ipGroup } from "../lib/ipGroup.js";
import { walletMessage } from "../lib/holdDiscountCore.js";

test("IPv6 addresses are grouped by their /64, IPv4 stays whole", () => {
  assert.equal(ipGroup("203.0.113.9"), "203.0.113.9");
  assert.equal(ipGroup("2001:db8:1:2:aaaa:bbbb:cccc:dddd"), "2001:db8:1:2");
  assert.equal(ipGroup("2001:db8:1:2:1::1"), "2001:db8:1:2");
  assert.equal(ipGroup("2001:DB8:0001:0002::5"), "2001:db8:1:2");
  assert.equal(ipGroup("2001:db8::1"), "2001:db8:0:0");
  assert.equal(ipGroup("::ffff:203.0.113.9"), "::ffff:203.0.113.9");
  assert.equal(ipGroup("unknown"), "unknown");
  assert.equal(ipGroup(""), "");
});

test("a picture is judged by its bytes, not by the type the browser reports", () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const webp = new Uint8Array([...Buffer.from("RIFF"), 1, 2, 3, 4, ...Buffer.from("WEBP"), 0]);
  const svg = Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  assert.equal(sniffImage(jpg), "jpg");
  assert.equal(sniffImage(png), "png");
  assert.equal(sniffImage(webp), "webp");
  assert.equal(sniffImage(svg), "svg");
  assert.equal(imageMatches(png, "image/png"), true);
  assert.equal(imageMatches(png, "image/jpeg"), false); // labelled wrongly
  assert.equal(imageMatches(Buffer.from("<html><script>alert(1)</script>"), "image/png"), false);
  assert.equal(imageMatches(Buffer.from("GIF89a"), "image/png"), false);
  assert.equal(imageMatches(new Uint8Array(0), "image/png"), false);
  assert.equal(imageMatches(png, "text/html"), false);
});

test("push addresses: only real browser push services over https", () => {
  for (const ok of [
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com/wp/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
    "https://web.push.apple.com/abc",
  ]) assert.equal(isPushServiceUrl(ok), true, ok);
  for (const bad of [
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://evil.example.com/x",
    "https://fcm.googleapis.com.evil.com/x",
    "https://evil.com/?https://fcm.googleapis.com/",
    "https://user:pw@fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x",
    "https://127.0.0.1/x",
    "https://169.254.169.254/latest/meta-data",
    "https://notify.windows.com.attacker.io/x",
    "javascript:alert(1)",
    "",
    null,
    42,
  ]) assert.equal(isPushServiceUrl(bad), false, String(bad));
});

test("the wallet message names the site, so a signature can't be reused for another website", () => {
  const base = { shopId: "a".repeat(24), address: "0x90F79bf6EB2c4f870365E785982E1f101E93b906", nonce: "n", issuedAt: new Date(0) };
  assert.ok(walletMessage({ ...base, domain: "reviews.example.com" }).includes("Site: reviews.example.com"));
  assert.notEqual(walletMessage({ ...base, domain: "a.com" }), walletMessage({ ...base, domain: "b.com" }));
});

test("every admin switch is a field of the settings model (otherwise saving it silently does nothing)", async () => {
  const { readFileSync } = await import("node:fs");
  const model = readFileSync(new URL("../models/AppSetting.js", import.meta.url), "utf8");
  const settings = readFileSync(new URL("../lib/tokenSettings.js", import.meta.url), "utf8");
  const keys = JSON.parse(/SWITCH_KEYS = (\[.*?\]);/s.exec(settings)[1]);
  assert.ok(keys.length >= 5);
  for (const k of keys) assert.match(model, new RegExp(`\\b${k}: Switch`), `${k} is missing from models/AppSetting.js`);
});

test("every admin-typed token setting is a field of the settings model (otherwise saving it silently does nothing)", async () => {
  const { readFileSync } = await import("node:fs");
  const { CFG_FIELDS } = await import("../lib/tokenCfgCore.js");
  const model = readFileSync(new URL("../models/AppSetting.js", import.meta.url), "utf8");
  const cfg = model.slice(model.indexOf("cfg: {"));
  for (const k of CFG_FIELDS) assert.match(cfg, new RegExp(`\\b${k}:`), `${k} is missing from the cfg part of models/AppSetting.js`);
});

test("sniffImage: SVG with a BOM, a comment or a DOCTYPE is still an SVG", async () => {
  const { sniffImage } = await import("../lib/imageSniff.js");
  const b = (s, bom) => new Uint8Array([...(bom ? [0xef, 0xbb, 0xbf] : []), ...Buffer.from(s)]);
  assert.equal(sniffImage(b("<svg xmlns='http://www.w3.org/2000/svg'/>", true)), "svg");
  assert.equal(sniffImage(b("<!-- made by x --><svg xmlns='http://www.w3.org/2000/svg'/>")), "svg");
  assert.equal(sniffImage(b("<!DOCTYPE svg PUBLIC 'x'><svg/>")), "svg");
  assert.equal(sniffImage(b("<!DOCTYPE html><html><body>hi</body></html>")), null);
});

test("ipGroup: IPv4-mapped IPv6 in hex form keeps the whole address", async () => {
  const { ipGroup } = await import("../lib/ipGroup.js");
  assert.equal(ipGroup("::ffff:102:304"), "::ffff:102:304");
  assert.equal(ipGroup("::ffff:1.2.3.4"), "::ffff:1.2.3.4");
  assert.equal(ipGroup("2001:db8:1:2:3:4:5:6"), ipGroup("2001:db8:1:2:ffff::1"));
});
