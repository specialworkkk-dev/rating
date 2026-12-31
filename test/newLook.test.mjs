// The new look is a switch: off until the admin turns it on, and its styles can never reach the old screens.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { NO_OPTS, OPT_KEYS, readOpts } from "../lib/nearbyOptsCore.js";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("each look has its own switch, off by default, with a field to be saved in", () => {
  for (const k of ["lookCustomer", "lookLari"]) {
    assert.equal(NO_OPTS[k], false);
    assert.match(read("models/AppSetting.js"), new RegExp(`\\b${OPT_KEYS[k]}\\b`));
  }
});

test("the first version's one switch counts only until each look has been set on its own", () => {
  const looks = (d) => { const o = readOpts(d); return [o.lookCustomer, o.lookLari, o.feed]; };
  assert.deepEqual(looks(null), [false, false, false]);
  assert.deepEqual(looks({ optNewLook: true }), [true, true, false]);
  assert.deepEqual(looks({ optNewLook: true, optLookCustomer: false }), [false, true, false]);
  assert.deepEqual(looks({ optNewLook: false, optLookLari: true }), [false, true, false]);
});

test("every style rule of the new look names one of its own classes", () => {
  const css = read("components/look/look.css").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@font-face\s*{[^}]*}/g, "").replace(/@keyframes[^{]+{(?:[^{}]*{[^}]*})*\s*}/g, "").replace(/@media[^{]+{/g, "");
  const loose = [...css.matchAll(/([^{}]+){[^{}]*}/g)].flatMap((m) => m[1].split(/,(?![^(]*\))/)).map((s) => s.trim()).filter((s) => s && !/\.lk\b|\[data-lk/.test(s));
  assert.deepEqual(loose, []);
});
