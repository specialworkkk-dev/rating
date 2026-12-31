// The new look is a switch: off until the admin turns it on, and its styles can never reach the old screens.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { NO_OPTS, OPT_KEYS } from "../lib/nearbyOptsCore.js";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("the new look is off by default and has a field to be saved in", () => {
  assert.equal(NO_OPTS.newLook, false);
  assert.match(read("models/AppSetting.js"), new RegExp(`\\b${OPT_KEYS.newLook}\\b`));
});

test("every style rule of the new look names one of its own classes", () => {
  const css = read("components/look/look.css").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@font-face\s*{[^}]*}/g, "").replace(/@keyframes[^{]+{(?:[^{}]*{[^}]*})*\s*}/g, "").replace(/@media[^{]+{/g, "");
  const loose = [...css.matchAll(/([^{}]+){[^{}]*}/g)].flatMap((m) => m[1].split(/,(?![^(]*\))/)).map((s) => s.trim()).filter((s) => s && !/\.lk\b|\[data-lk/.test(s));
  assert.deepEqual(loose, []);
});
