import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  presetRange,
  sumDaily,
  formatINR,
  utcToday,
} from "../utils/analytics.js";
import {
  dateRangeValid,
  getPerformance,
  getPerformanceDetail,
} from "../../reader/services/account.service.js";

const api = JSON.parse(
  readFileSync(
    new URL("../../../docs/endpoints/Granula_OpenAPI_v1.json", import.meta.url),
  ),
);
const examples = (path) =>
  api.paths[path].get.responses["200"].content["application/json"].examples
    .default.value;
const list = examples("/creator/content-performance/");
const detail = examples("/creator/content-performance/{content_id}/");
const context = "dashboard-test";
const headers = {
  "Content-Type": "application/json",
  "X-Auth-Context": context,
};

test("UTC presets include today across month and year boundaries", () => {
  const now = new Date("2026-01-02T01:00:00Z");
  assert.equal(utcToday(now), "2026-01-02");
  assert.deepEqual(presetRange(7, now), {
    from: "2025-12-27",
    to: "2026-01-02",
  });
  assert.deepEqual(presetRange(30, now), {
    from: "2025-12-04",
    to: "2026-01-02",
  });
  assert.deepEqual(presetRange(90, now), {
    from: "2025-10-05",
    to: "2026-01-02",
  });
  assert.throws(() => presetRange(31, now));
});
test("custom ranges reject future, reversed, invalid and excessive dates", () => {
  const future = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  assert.equal(dateRangeValid("", ""), true);
  assert.equal(dateRangeValid("2025-01-01", "2025-03-31"), true);
  assert.equal(dateRangeValid("2025-01-01", "2025-04-01"), false);
  assert.equal(dateRangeValid("2025-03-01", "2025-02-01"), false);
  assert.equal(dateRangeValid("2025-02-30", "2025-03-01"), false);
  assert.equal(dateRangeValid(future, future), false);
});
test("period aggregation uses exact paise, handles zeros and rejects missing values", () => {
  assert.deepEqual(
    sumDaily([
      { views: 2, paid_unlocks: 1, earnings_minor: 1550 },
      { views: 0, paid_unlocks: 0, earnings_minor: 500 },
    ]),
    { views: 2, paid_unlocks: 1, earnings_minor: 2050 },
  );
  assert.deepEqual(sumDaily([]), {
    views: 0,
    paid_unlocks: 0,
    earnings_minor: 0,
  });
  assert.equal(formatINR(123456789), "₹12,34,567.89");
  assert.equal(formatINR(0), "₹0.00");
  assert.throws(() => sumDaily([{ views: 0, paid_unlocks: 0 }]));
  assert.throws(() =>
    sumDaily([
      { views: Number.MAX_SAFE_INTEGER, paid_unlocks: 0, earnings_minor: 0 },
      { views: 1, paid_unlocks: 0, earnings_minor: 0 },
    ]),
  );
});
test("performance filters use documented parameters and reject mixed modes", async () => {
  const original = globalThis.fetch;
  let payload = list;
  globalThis.fetch = async (url, options) => {
    assert.equal(
      url,
      "/api/v1/creator/content-performance?page=1&page_size=20&type=image&status=published",
    );
    assert.equal(options.credentials, "include");
    return new Response(JSON.stringify(payload), { headers });
  };
  try {
    assert.equal(
      (await getPerformance({ context, type: "image", status: "published" }))
        .results.length,
      1,
    );
    payload = {
      ...list,
      results: [list.results[0], { ...list.results[0], mode: "mock" }],
    };
    await assert.rejects(
      getPerformance({ context, type: "image", status: "published" }),
      { code: "INVALID_RESPONSE" },
    );
  } finally {
    globalThis.fetch = original;
  }
});
test("section detail uses stable identity, permits null price and rejects mode mismatch", async () => {
  const original = globalThis.fetch;
  let payload = {
    ...detail,
    sections: detail.sections.map((s, i) =>
      i ? s : { ...s, current_price_minor: null },
    ),
  };
  globalThis.fetch = async () =>
    new Response(JSON.stringify(payload), { headers });
  try {
    const result = await getPerformanceDetail(detail.content_id, { context });
    assert.equal(result.sections[0].current_price_minor, null);
    assert.equal(
      result.sections[0].earnings_minor,
      detail.sections[0].earnings_minor,
    );
    payload = {
      ...detail,
      sections: [{ ...detail.sections[0], mode: "mock" }],
    };
    await assert.rejects(getPerformanceDetail(detail.content_id, { context }), {
      code: "INVALID_RESPONSE",
    });
    await assert.rejects(getPerformanceDetail("invalid", { context }));
  } finally {
    globalThis.fetch = original;
  }
});
