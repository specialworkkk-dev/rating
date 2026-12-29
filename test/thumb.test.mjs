import assert from "node:assert/strict";
import test from "node:test";
import { bucketKey } from "../lib/photoKey.js";
import { thumbKey, thumbUrl } from "../lib/thumbCore.js";

const shop = "a".repeat(24);

test("only a photo named as having a small copy gets one", () => {
  assert.equal(thumbUrl(`https://pub-x.r2.dev/deals/${shop}/1700-ab12-t.webp`), `https://pub-x.r2.dev/deals/${shop}/1700-ab12-s.webp`);
  assert.equal(thumbUrl(`https://pub-x.r2.dev/deals/${shop}/1700-ab12-t.jpg`), `https://pub-x.r2.dev/deals/${shop}/1700-ab12-s.jpg`);
  assert.equal(thumbUrl(`https://pub-x.r2.dev/deals/${shop}/1700-ab12.webp`), null); // uploaded before small copies
  assert.equal(thumbUrl(null), null);
  assert.equal(thumbUrl(undefined), null);
});

test("a Cloudinary photo is made small by its address", () => {
  const u = `https://res.cloudinary.com/demo/image/upload/v1/review-booster/deals/${shop}/abc.jpg`;
  assert.equal(thumbUrl(u), `https://res.cloudinary.com/demo/image/upload/c_limit,w_400,h_400,q_auto,f_auto/v1/review-booster/deals/${shop}/abc.jpg`);
});

test("the small copy's place in the bucket is one the nightly sweep knows", () => {
  const key = bucketKey(`https://pub-x.r2.dev/deals/${shop}/1700-ab12-t.webp`);
  assert.equal(thumbKey(key), `deals/${shop}/1700-ab12-s.webp`);
  assert.equal(thumbKey(`deals/${shop}/1700-ab12-s.webp`), null); // a small copy has no small copy
  assert.equal(thumbKey(null), null);
});
