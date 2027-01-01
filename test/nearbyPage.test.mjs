// The saved home page of Nearby Deals: how long it is kept, and what makes it be built again. Every rebuild uses up part of the hosting
// plan's monthly allowance of page saves, so a change here that rebuilds it more often can switch the whole site off at the end of a month.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { freshMs, listCacheSeconds, PAGE_SECONDS } from "../lib/economyCore.js";

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const routes = (dir) => fs.readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true }).filter((f) => f.endsWith("route.js")).map((f) => `${dir}/${f}`);

test("the home page is kept for half an hour in every language, and a phone asks for the fresh list long before that", () => {
  assert.equal(PAGE_SECONDS, 1800);
  assert.match(read("app/nearby/l/[lang]/page.jsx"), new RegExp(`^export const revalidate = ${PAGE_SECONDS};`, "m"));
  assert.ok(freshMs("page", false) < PAGE_SECONDS * 1000);
  assert.ok(freshMs("page", true) < PAGE_SECONDS * 1000, "also in economy mode");
});

test("the shop list that phones ask for is shared for two minutes, so a vendor's change is seen within about four", () => {
  const c = listCacheSeconds(false);
  assert.deepEqual(c, { max: 20, shared: 120, swr: 120 });
  assert.ok(c.max + c.shared + c.swr <= 260);
});

test("a vendor's own change never rebuilds the home page", () => {
  const all = routes("app/api/dashboard");
  assert.ok(all.length > 10);
  for (const f of all) assert.doesNotMatch(read(f), /clearNearbyCache/, `${f} should use clearNearbyLists`);
  assert.ok(all.filter((f) => /clearNearbyLists\(\)/.test(read(f))).length >= 8, "the lists are still refreshed");
});

test("nothing drops the saved home page except clearNearbyCache", () => {
  // lib/shopCache.js once did it by the tag's name, so a lari vendor's new opening hours rebuilt the page in every language.
  const files = ["app", "lib", "components"].flatMap((d) => fs.readdirSync(new URL(`../${d}`, import.meta.url), { recursive: true }).filter((f) => /\.jsx?$/.test(f)).map((f) => `${d}/${f}`));
  assert.ok(files.length > 200);
  assert.deepEqual(files.filter((f) => /revalidateTag\(\s*(NEARBY_TAG|["'`]nearby["'`])/.test(read(f))), ["lib/deals.js"]);
  assert.deepEqual(files.filter((f) => /revalidatePath\(\s*[`"']\/(nearby|["'`])/.test(read(f))), []);
});

test("the admin's change rebuilds the home page of every language", () => {
  for (const f of routes("app/api/admin")) assert.doesNotMatch(read(f), /clearNearbyLists/, `${f} should use clearNearbyCache`);
  assert.match(read("lib/deals.js"), /revalidateTag\(NEARBY_TAG, \{ expire: 0 \}\)/);
  const home = read("components/NearbyHome.jsx"); // both of the copies that can give the page its tag carry it
  assert.equal(home.match(/unstable_cache\(/g).length, 2);
  assert.equal(home.match(/tags: \[NEARBY_TAG\]/g).length, 2);
});

test("no language's home page is made while the site is being built: it can't know the admin's switches, so it would open in the old look", async () => {
  const page = read("app/nearby/l/[lang]/page.jsx");
  assert.match(page, /generateStaticParams\(\) \{\s*return \[\];/);
  assert.equal(fs.existsSync(new URL("../app/nearby/page.jsx", import.meta.url)), false, "a page here would be prebuilt again");
  assert.doesNotMatch(read("components/NearbyHome.jsx"), /NEXT_PHASE/);
  const { default: config } = await import("../next.config.mjs");
  const { beforeFiles } = await config.rewrites();
  const home = beforeFiles.filter((r) => r.source === "/nearby");
  assert.deepEqual(home.at(-1), { source: "/nearby", destination: "/nearby/l/en" }); // whoever is left gets English
  assert.match(read("app/api/nearby/look/[now]/route.js"), /generateStaticParams = \(\) => \[\]/); // the same for the answer "which look is it"
  assert.deepEqual([...new Set(home.map((r) => r.destination))].sort(), ["/nearby/l/en", "/nearby/l/gu", "/nearby/l/hi"]);
});

test("a customer's visit saves nothing on the server: the hosting plan counts every saved copy", () => {
  for (const f of ["app/api/nearby/route.js", "lib/ads.js", "lib/nearbyOpts.js", "lib/economy.js"]) assert.doesNotMatch(read(f), /unstable_cache\(/, f);
  // In lib/deals.js: the copy of a shop's page (once a day) and the admin's tap totals, nothing for the lists.
  const lives = [...read("lib/deals.js").matchAll(/\{ revalidate: (\w+)/g)].map((m) => Number(m[1]));
  assert.deepEqual(lives, [86400, 300]);
});
