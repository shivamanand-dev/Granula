import test from "node:test";
import assert from "node:assert/strict";
import { groupStudioCards } from "../utils/studioLayout.js";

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
