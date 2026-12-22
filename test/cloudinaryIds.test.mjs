import assert from "node:assert/strict";
import test from "node:test";
import { publicIdFromUrl } from "../lib/cloudinary.js";

const id = "6b2a9617419e95e8db4d517f";
const url = (path) => `https://res.cloudinary.com/demo/image/upload/${path}`;

test("public id of our product, offer and shop-front photos (version and extension dropped)", () => {
  assert.equal(publicIdFromUrl(url(`v1700000000/review-booster/deals/${id}/1797-ab12.jpg`), "demo"), `review-booster/deals/${id}/1797-ab12`);
  assert.equal(publicIdFromUrl(url(`review-booster/offers/${id}/x.webp`), "demo"), `review-booster/offers/${id}/x`);
  assert.equal(publicIdFromUrl(url(`v1/review-booster/shopfront/${id}/front-1.png`), "demo"), `review-booster/shopfront/${id}/front-1`);
  assert.equal(publicIdFromUrl(url(`c_limit,w_900/v5/review-booster/deals/${id}/a.jpg`), "demo"), `review-booster/deals/${id}/a`);
});

test("anything that is not ours gives null, so it can never be deleted", () => {
  assert.equal(publicIdFromUrl(url(`v1/review-booster/logos/${id}/a.jpg`), "demo"), null, "logos are not touched");
  assert.equal(publicIdFromUrl(url(`v1/review-booster/deals/${id}/a.jpg`), "other"), null, "another cloud");
  assert.equal(publicIdFromUrl(url(`v1/other-folder/deals/${id}/a.jpg`), "demo"), null);
  assert.equal(publicIdFromUrl(url(`v1/review-booster/deals/${id}/../x.jpg`), "demo"), null);
  assert.equal(publicIdFromUrl(url(`v1/review-booster/deals/${id}/a.jpg?x=1`), "demo"), null);
  assert.equal(publicIdFromUrl(`https://evil.example/demo/image/upload/v1/review-booster/deals/${id}/a.jpg`, "demo"), null);
  assert.equal(publicIdFromUrl("not a url", "demo"), null);
  assert.equal(publicIdFromUrl(null, "demo"), null);
  assert.equal(publicIdFromUrl(url(`v1/review-booster/deals/${id}/a.jpg`), undefined), null);
});
