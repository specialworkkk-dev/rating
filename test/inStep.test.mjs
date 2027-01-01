// Nothing saved, built early or remembered may disagree with the admin's switches, the language or the look. These guard the rules that keep it so.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { notOlder, optsAsked, optsParam } from "../lib/nearbyOptsCore.js";

const root = new URL("..", import.meta.url).pathname;
const files = (dir) => readdirSync(join(root, dir), { recursive: true }).map((f) => `${dir}/${f}`).filter((f) => /\.(js|jsx)$/.test(f));
const all = ["app", "components", "lib"].flatMap(files).map((f) => [f, readFileSync(join(root, f), "utf8")]);
const read = (f) => readFileSync(join(root, f), "utf8");
const having = (re) => all.filter(([, s]) => re.test(s)).map(([f]) => f).sort();

test("an answer from before a change of the switches is never used after it", () => {
  assert.equal(optsParam(0), "");
  assert.equal(optsParam(-1), "");
  assert.equal(optsParam(1700000000000), "?o=1700000000000");
  assert.equal(optsParam(5, "&"), "&o=5");
  const asked = (v) => optsAsked(new URLSearchParams(v));
  assert.equal(asked("o=1700000000000"), 1700000000000);
  for (const odd of ["", "o=", "o=-5", "o=1e9", "o=abc", `o=${"9".repeat(40)}`]) assert.equal(asked(odd), 0);
  assert.equal(notOlder(10, 20), false);
  assert.equal(notOlder(20, 20), true);
  assert.equal(notOlder(-1, 20), false); // the database did not answer: "everything off" is not believed
  assert.equal(notOlder(undefined, 20), true);
});

test("every list and the two switches of a product are asked with the latest change", () => {
  for (const [f, s] of all.filter(([f]) => f.startsWith("components/")))
    for (const [line] of s.matchAll(/^.*fetch\(.\/api\/nearby(\/guide)?["`?$].*$/gm)) assert.ok(line.includes("optsParam(") || line.includes("${qs}"), `${f}: ${line.trim()}`);
});

test("the switches have one reader and one place that changes them", () => {
  assert.deepEqual(having(/["'](nearbyopts|nearbyguide)["']/), ["lib/nearbyOpts.js"]);
});

test("the phone's language is written in one place, which also forgets the saved pages", () => {
  assert.deepEqual(having(/document\.cookie = .*(LANG_COOKIE|NB_COOKIE|rb_lang)/), ["components/phoneLang.js"]);
  assert.match(read("components/phoneLang.js"), /samesite=lax`;\n\s+forgetPages\(\)/);
  const name = read("public/sw.js").match(/const PAGES = "([^"]+)"/)[1];
  assert.ok(read("components/phoneLang.js").includes(`"${name}"`), "the page and the service worker must mean the same saved copies");
});

test("every loading screen that depends on the look has all three states", () => {
  for (const f of having(/lk-never/).filter((f) => f.endsWith("sx"))) {
    assert.ok(read(f).includes("lk-only") && read(f).includes("<LkUnsure />"), f);
  }
  const css = read("components/look/look.css");
  assert.match(css, /html\[data-lk="1"\] \.lk-only \{ display: block; \}/);
  assert.match(css, /html\[data-lk="0"\] \.lk-never \{ display: block; \}/);
  assert.doesNotMatch(css, /html\[data-lk\] \.lk-(only|never)/);
});

test("no page reads the switches while the site is being built", () => {
  for (const f of files("app").filter((f) => /\/(page|layout)\.jsx$/.test(f))) {
    const s = read(f);
    if (!/generateStaticParams/.test(s)) continue;
    assert.match(s, /generateStaticParams\(\) \{\s*return \[\];/, `${f}: a page with an address of its own must be made at its first visit`);
  }
});

test("a setting kept in Next's cache is dropped by whatever changes it", () => {
  for (const [f, s] of all) {
    if (!/AppSetting\.(updateOne|findOneAndUpdate)/.test(s) || !/unstable_cache\(/.test(s) || !f.startsWith("lib/") || f === "lib/services.js") continue; // (services.js only notes which alert it sent last)
    if (/AppSetting\.findById/.test(s) && /tags: \[/.test(s)) assert.match(s, /revalidateTag\(/, f);
  }
  for (const [f, s] of all) if (/let memo = null/.test(s) && /AppSetting\.updateOne/.test(s)) assert.match(s, /memo = null;\n(?!.*let)/, f);
});
