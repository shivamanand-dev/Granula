import test from "node:test";
import assert from "node:assert/strict";
import {
  columnCount,
  groupStudioCards,
  serverColumnCount,
  subscribeToLayout,
} from "../utils/studioLayout.js";

test("wide desktop fills four columns before stacking cards", () => {
  assert.deepEqual(groupStudioCards([1, 2, 3, 4, 5, 6], 4), [
    [1, 5],
    [2, 6],
    [3],
    [4],
  ]);
});

test("responsive breakpoints keep the two layouts in sync", () => {
  const previous = globalThis.window;
  let width = 1400;
  const queries = [];
  globalThis.window = {
    matchMedia(query) {
      const breakpoint = Number(query.match(/\d+/)[0]);
      const media = {
        matches: width <= breakpoint,
        addEventListener() {},
        removeEventListener() {},
      };
      queries.push(media);
      return media;
    },
  };
  try {
    assert.equal(serverColumnCount(), 4);
    for (const [value, expected] of [
      [1400, 4],
      [1200, 3],
      [900, 2],
      [650, 1],
    ]) {
      width = value;
      assert.equal(columnCount(), expected);
    }
    const cleanup = subscribeToLayout(() => {});
    assert.equal(typeof cleanup, "function");
    cleanup();
  } finally {
    globalThis.window = previous;
  }
});

test("Studio fills three desktop columns before stacking cards", () => {
  assert.deepEqual(groupStudioCards([1, 2, 3, 4, 5, 6, 7], 3), [
    [1, 4, 7],
    [2, 5],
    [3, 6],
  ]);
});
test("Studio redistributes cards for tablet and phone without duplicates", () => {
  assert.deepEqual(groupStudioCards([1, 2, 3, 4, 5], 2), [
    [1, 3, 5],
    [2, 4],
  ]);
  assert.deepEqual(groupStudioCards([1, 2, 3], 1), [[1, 2, 3]]);
});
