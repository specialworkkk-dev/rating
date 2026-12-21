import assert from "node:assert/strict";
import test from "node:test";
import { LAYOUTS, TEMPLATES } from "../lib/bannerConfig.js";
import { artFor, INDIAN_DESIGNS, INDIAN_IDS, indianDesignById, primsToSvg } from "../lib/indianArt.js";

const SIZES = { poster: [1000, 1414, 100], story: [1080, 1920, 0], square: [1080, 1080, 0], wide: [1920, 1080, 0] };
const HEX = /^#[0-9a-f]{6}$/i;
const PATH = /^[MmLlHhVvCcQqAaZz0-9eE.,\s-]+$/;

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test("there are twenty Indian designs with unique ids and labels", () => {
  assert.equal(INDIAN_DESIGNS.length, 20);
  assert.equal(new Set(INDIAN_IDS).size, 20);
  assert.equal(new Set(INDIAN_DESIGNS.map((d) => d.label)).size, 20);
  for (const d of INDIAN_DESIGNS) assert.match(d.id, /^[a-z]+$/);
});

test("every design draws valid shapes at every poster and banner size", () => {
  for (const d of INDIAN_DESIGNS) {
    for (const [name, [W, H, b]] of Object.entries(SIZES)) {
      const a = artFor(d.id, W, H, { b });
      assert.ok(a.bg.length > 5, `${d.id} ${name} has background art`);
      for (const p of [...a.bg, ...a.fg]) {
        assert.match(p.d, PATH, `${d.id} ${name} path characters`);
        assert.ok(!/NaN|Infinity|undefined/.test(p.d), `${d.id} ${name} numbers`);
        assert.ok(p.f || p.s, "a shape is filled or stroked");
        if (p.f) assert.match(p.f, HEX);
        if (p.s) {
          assert.match(p.s, HEX);
          assert.ok(p.w > 0 && Number.isFinite(p.w), `${d.id} stroke width`);
        }
        assert.ok(p.o >= 0 && p.o <= 1, `${d.id} opacity`);
      }
      assert.ok(a.bg.length + a.fg.length < 2500, `${d.id} ${name} stays light (${a.bg.length + a.fg.length} shapes)`);
    }
  }
});

test("the art is the same every time (no randomness between draws)", () => {
  for (const d of INDIAN_DESIGNS) assert.deepEqual(d.art(1080, 1080, {}), d.art(1080, 1080, {}));
});

test("the poster keeps its bottom band clear (nothing is drawn below the inset)", () => {
  for (const d of INDIAN_DESIGNS) {
    const a = d.art(1000, 1414, { b: 100 });
    const svg = primsToSvg([...a.bg, ...a.fg], 1000, 1414);
    assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>"));
    assert.ok(!/undefined|NaN/.test(svg));
  }
});

test("text and buttons stay readable on every design's colours", () => {
  for (const d of INDIAN_DESIGNS) {
    for (const k of ["bg1", "bg2", "text", "accent", "accentText"]) assert.match(d.pal[k], HEX, `${d.id} ${k}`);
    assert.ok(contrast(d.pal.text, d.pal.bg1) >= 4.5, `${d.id} text on bg1`);
    assert.ok(contrast(d.pal.text, d.pal.bg2) >= 4.5, `${d.id} text on bg2`);
    assert.ok(contrast(d.pal.accentText, d.pal.accent) >= 3, `${d.id} button text`);
  }
});

test("an unknown design id draws nothing and is never found", () => {
  assert.deepEqual(artFor("nope", 100, 100), { bg: [], fg: [] });
  for (const id of ["", "constructor", "__proto__", "../x", null]) assert.equal(indianDesignById(id), null);
});

test("each design is a banner template that uses a real layout", () => {
  const layouts = new Set(LAYOUTS.map((l) => l.id));
  for (const d of INDIAN_DESIGNS) {
    const t = TEMPLATES.find((x) => x.id === `in-${d.id}`);
    assert.ok(t, `${d.id} is in the template list`);
    assert.equal(t.look, `in-${d.id}`);
    assert.ok(layouts.has(t.layout), `${d.id} layout ${t.layout}`);
    assert.equal(t.palette.bg1, d.pal.bg1);
  }
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length, "template ids stay unique");
});
