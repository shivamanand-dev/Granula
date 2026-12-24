import test from "node:test";
import assert from "node:assert/strict";
import {
  allowedRect,
  mapDrag,
  overlaps,
  moveRect,
  resizeRect,
  validRect,
} from "../geometry/rectangles.js";
import { initialHistory, regionHistory } from "../state/regions.js";
import { validateFile } from "../state/validateFile.js";
import { parsePricePaise } from "../../blog-editor/utils/price.js";
import { parseRegionPrice } from "../utils/pricing.js";
import { editorCapabilities } from "../utils/editorCapabilities.js";
import { applyOpaqueMasks } from "../utils/maskedPreview.js";
import {
  recommendationToLocal,
  toSectionWrite,
} from "../adapters/imageSection.js";

test("validates selected file type and ten MiB limit", () => {
  assert.equal(validateFile({ type: "image/png", size: 10485760 }), "");
  assert.ok(validateFile({ type: "image/gif", size: 1 }));
  assert.ok(validateFile({ type: "image/jpeg", size: 10485761 }));
  assert.ok(validateFile({ type: "image/webp", size: 0 }));
});
test("maps reverse drags under image scaling and offset", () => {
  const frame = { left: 40, top: 80, width: 600, height: 400 };
  const a = { x: 90, y: 105 },
    b = { x: 190, y: 180 };
  const rect = { x: 100, y: 50, width: 200, height: 150 };
  assert.deepEqual(mapDrag(a, b, frame, 1200, 800), rect);
  assert.deepEqual(mapDrag(b, a, frame, 1200, 800), rect);
  assert.equal(mapDrag(a, a, frame, 1200, 800), null);
  assert.equal(mapDrag(a, { x: 700, y: 180 }, frame, 1200, 800), null);
});

test("equivalent drags at different zooms preserve image coordinates", () => {
  const a = mapDrag(
    { x: 50, y: 25 },
    { x: 150, y: 100 },
    { left: 0, top: 0, width: 600, height: 400 },
    1200,
    800,
  );
  const b = mapDrag(
    { x: 200, y: 90 },
    { x: 400, y: 240 },
    { left: 100, top: 40, width: 1200, height: 800 },
    1200,
    800,
  );
  assert.deepEqual(a, b);
});
test("rejects overflow and overlap while allowing touching edges", () => {
  const a = { x: 0, y: 0, width: 100, height: 100 };
  assert.equal(validRect({ ...a, x: 1150 }, 1200, 800), false);
  assert.equal(overlaps(a, { x: 100, y: 0, width: 20, height: 20 }), false);
  assert.equal(
    allowedRect(
      { x: 99, y: 0, width: 20, height: 20 },
      [{ localId: "a", selection: { rect: a } }],
      { width: 1200, height: 800 },
    ),
    false,
  );
});

test("move and all corner resizes keep integer image coordinates", () => {
  const rect = { x: 20, y: 30, width: 100, height: 80 };
  assert.deepEqual(moveRect(rect, 5, -5), {
    x: 25,
    y: 25,
    width: 100,
    height: 80,
  });
  assert.deepEqual(resizeRect(rect, 5, 10, "nw"), {
    x: 25,
    y: 40,
    width: 95,
    height: 70,
  });
  assert.deepEqual(resizeRect(rect, 5, 10, "ne"), {
    x: 20,
    y: 40,
    width: 105,
    height: 70,
  });
  assert.deepEqual(resizeRect(rect, 5, 10, "sw"), {
    x: 25,
    y: 30,
    width: 95,
    height: 90,
  });
  assert.deepEqual(resizeRect(rect, 5, 10, "se"), {
    x: 20,
    y: 30,
    width: 105,
    height: 90,
  });
});
test("local history handles creation, edits, nullable pricing, deletion and undo", () => {
  const region = {
    localId: "local-1",
    selection: {
      kind: "image_region",
      rect: { x: 0, y: 0, width: 10, height: 10 },
    },
    price_minor: null,
  };
  let state = regionHistory(initialHistory, {
    type: "reset",
    dimensions: { width: 100, height: 100 },
  });
  state = regionHistory(state, { type: "add", region });
  state = regionHistory(state, {
    type: "update",
    id: region.localId,
    patch: { price_minor: parsePricePaise("15.50") },
  });
  assert.equal(state.present[0].price_minor, 1550);
  state = regionHistory(state, { type: "remove", id: region.localId });
  assert.equal(state.present.length, 0);
  state = regionHistory(state, { type: "undo" });
  assert.equal(state.present[0].price_minor, 1550);
  state = regionHistory(state, { type: "undo" });
  assert.equal(state.present[0].price_minor, null);
  state = regionHistory(state, { type: "redo" });
  assert.equal(state.present[0].price_minor, 1550);
});

test("region validation rejects containment, identical, fractional and negative rectangles", () => {
  const a = { x: 10, y: 10, width: 20, height: 20 };
  assert.equal(overlaps(a, { x: 15, y: 15, width: 5, height: 5 }), true);
  assert.equal(overlaps(a, { ...a }), true);
  assert.equal(overlaps(a, { x: 30, y: 30, width: 5, height: 5 }), false);
  assert.equal(validRect({ ...a, x: -1 }, 100, 100), false);
  assert.equal(validRect({ ...a, width: 0 }, 100, 100), false);
  assert.equal(validRect({ ...a, y: 1.5 }, 100, 100), false);
});

test("pricing accepts null and provisional boundaries only", () => {
  assert.equal(parseRegionPrice(""), null);
  assert.equal(parseRegionPrice("1"), 100);
  assert.equal(parseRegionPrice("1000.00"), 100000);
  for (const price of ["0", "0.99", "1000.01", "1.001", "1e3", "-1"])
    assert.throws(() => parseRegionPrice(price));
});

test("history rejects invalid edits, snapshots and frozen geometry", () => {
  const dimensions = { width: 100, height: 100 };
  const region = {
    localId: "a",
    selection: {
      kind: "image_region",
      rect: { x: 0, y: 0, width: 10, height: 10 },
    },
    price_minor: null,
  };
  let state = regionHistory(initialHistory, { type: "reset", dimensions });
  state = regionHistory(state, { type: "add", region });
  const invalid = regionHistory(state, {
    type: "update",
    id: "a",
    patch: {
      selection: {
        kind: "image_region",
        rect: { x: -1, y: 0, width: 10, height: 10 },
      },
    },
  });
  assert.equal(invalid, state);
  const frozen = {
    ...state,
    status: "unpublished",
    firstPublishedAt: "2026-01-01",
  };
  assert.equal(editorCapabilities(frozen).geometry, false);
  assert.equal(regionHistory(frozen, { type: "remove", id: "a" }), frozen);
  assert.equal(
    regionHistory(frozen, {
      type: "update",
      id: "a",
      patch: { price_minor: null },
    }),
    frozen,
  );
  assert.equal(
    regionHistory(frozen, {
      type: "update",
      id: "a",
      patch: { price_minor: 500 },
    }).present[0].price_minor,
    500,
  );
  assert.equal(regionHistory(frozen, { type: "undo" }), frozen);
  const corrupted = {
    ...state,
    past: [
      [
        {
          ...region,
          selection: {
            kind: "image_region",
            rect: { x: -1, y: 0, width: 1, height: 1 },
          },
        },
      ],
    ],
  };
  assert.equal(regionHistory(corrupted, { type: "undo" }), corrupted);
});

test("opaque raster masking is independent of protected pixels", () => {
  function render(protectedValue) {
    const pixels = new Uint8Array([
      9,
      9,
      9,
      255,
      protectedValue,
      4,
      7,
      255,
      8,
      8,
      8,
      255,
    ]);
    const context = {
      save() {},
      restore() {},
      setTransform() {},
      fillRect(x, y, width, height) {
        assert.deepEqual([x, y, width, height], [1, 0, 1, 1]);
        pixels.set([20, 19, 28, 255], 4);
      },
    };
    applyOpaqueMasks(
      context,
      [
        {
          localId: "a",
          price_minor: null,
          selection: {
            kind: "image_region",
            rect: { x: 1, y: 0, width: 1, height: 1 },
          },
        },
      ],
      { width: 3, height: 1 },
      "#14131c",
    );
    assert.equal(context.globalAlpha, 1);
    assert.equal(context.globalCompositeOperation, "source-over");
    return pixels;
  }
  assert.deepEqual(render(20), render(220));
  assert.deepEqual(
    [...render(20)],
    [9, 9, 9, 255, 20, 19, 28, 255, 8, 8, 8, 255],
  );
});

test("masking replaces every pixel in a multi-pixel region without changing its neighbors", () => {
  const width = 4,
    height = 3;
  const rect = { x: 1, y: 1, width: 2, height: 2 };
  function render(seed) {
    const pixels = new Uint8Array(width * height * 4).fill(77);
    for (let y = rect.y; y < rect.y + rect.height; y += 1) {
      for (let x = rect.x; x < rect.x + rect.width; x += 1) {
        pixels.fill(seed, (y * width + x) * 4, (y * width + x) * 4 + 4);
      }
    }
    const context = {
      save() {},
      restore() {},
      setTransform() {},
      fillRect(x, y, w, h) {
        for (let row = y; row < y + h; row += 1)
          for (let col = x; col < x + w; col += 1)
            pixels.set([20, 19, 28, 255], (row * width + col) * 4);
      },
    };
    applyOpaqueMasks(
      context,
      [
        {
          localId: "a",
          price_minor: null,
          selection: { kind: "image_region", rect },
        },
      ],
      { width, height },
      "#14131c",
    );
    return pixels;
  }
  const result = render(0);
  assert.deepEqual(result, render(255));
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const pixel = [
        ...result.slice((y * width + x) * 4, (y * width + x) * 4 + 4),
      ];
      assert.deepEqual(
        pixel,
        x >= 1 && x < 3 && y >= 1 ? [20, 19, 28, 255] : [77, 77, 77, 77],
      );
    }
});

test("adapters strip local identifiers and reject stale recommendations", () => {
  const rect = { x: 0, y: 0, width: 10, height: 10 };
  const recommendation = {
    id: "suggestion",
    selection: { kind: "image_region", rect },
    score: 80,
    currency: "INR",
    suggested_price_minor: 500,
    description: "Detail",
    reason: "Reason",
    price_reason: "Price reason",
  };
  const dimensions = { width: 100, height: 100 };
  const region = recommendationToLocal(
    recommendation,
    2,
    2,
    [],
    dimensions,
    "local-1",
  );
  assert.deepEqual(toSectionWrite(region, dimensions), {
    selection: { kind: "image_region", rect },
    price_minor: 500,
  });
  assert.throws(() =>
    recommendationToLocal(recommendation, 2, 3, [], dimensions, "local-1"),
  );
});
