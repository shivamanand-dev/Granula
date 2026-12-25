import test from "node:test";
import assert from "node:assert/strict";
import { tooltipPosition } from "../../../components/ui/tooltipPosition.js";

test("tooltip stays below and clamps to the viewport near the right edge", () => {
  const result = tooltipPosition(
    { left: 950, top: 40, bottom: 80, width: 40 },
    { width: 260, height: 120 },
    { width: 1000, height: 700 },
  );
  assert.equal(result.placement, "below");
  assert.equal(result.left, 732);
  assert.equal(result.top, 90);
  assert.equal(result.pointer, 238);
});

test("tooltip moves above the trigger when there is insufficient space below", () => {
  const result = tooltipPosition(
    { left: 20, top: 640, bottom: 680, width: 40 },
    { width: 260, height: 120 },
    { width: 1000, height: 700 },
  );
  assert.equal(result.placement, "above");
  assert.equal(result.left, 8);
  assert.equal(result.top, 510);
  assert.equal(result.pointer, 32);
});
