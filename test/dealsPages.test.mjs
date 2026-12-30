import { test } from "node:test";
import assert from "node:assert/strict";
import { PAGE_SIZE_START, PAGE_SIZES, pageSlice } from "../lib/dealsCore.js";

const thirty = Array.from({ length: 30 }, (_, i) => i + 1);

test("lari product pages: 3, 5 or 10, starting at 5, and every product is on exactly one page", () => {
  assert.deepEqual(PAGE_SIZES, [3, 5, 10]);
  assert.equal(PAGE_SIZE_START, 5);
  for (const size of PAGE_SIZES) {
    const { pages } = pageSlice(thirty, 1, size);
    assert.equal(pages, 30 / size);
    assert.deepEqual(Array.from({ length: pages }, (_, i) => pageSlice(thirty, i + 1, size).items).flat(), thirty);
  }
});

test("lari product pages: a page that no longer exists shows the last one, and an empty list is one empty page", () => {
  assert.deepEqual(pageSlice(thirty.slice(0, 10), 3, 5), { items: [6, 7, 8, 9, 10], page: 2, pages: 2 });
  assert.deepEqual(pageSlice([], 4, 5), { items: [], page: 1, pages: 1 });
  assert.equal(pageSlice(thirty, 0, 5).page, 1);
});
