import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  aiAvailable,
  analyzeImage,
  buildAnalysisRequest,
} from "../services/aiAnalysis.service.js";
import {
  recommendationSectionPayload,
  validateAnalysis,
} from "../utils/recommendationValidation.js";

const fixture = JSON.parse(
  readFileSync(
    new URL(
      "../../../docs/endpoints/Granula_API_mock_fixtures.json",
      import.meta.url,
    ),
  ),
);
const content = fixture.scenario.image_draft;
const limits = {
  min_price_minor: 100,
  max_price_minor: 100000,
  max_ai_recommendations: 5,
};
const valid = () => ({
  content_id: content.id,
  revision: content.revision,
  recommendations: [
    {
      id: "00000000-0000-4000-8000-000000000092",
      selection: {
        kind: "image_region",
        rect: { x: 10, y: 400, width: 100, height: 100 },
      },
      description: "Detail",
      score: 82,
      reason: "Visually important.",
      suggested_price_minor: 1000,
      currency: "INR",
      price_reason: "A distinct detail.",
    },
  ],
});

test("analysis contract builds a bodyless revision-pinned authenticated request", () => {
  const request = buildAnalysisRequest(content.id, "context", 5, "csrf", undefined, content.id, () => content.id);
  assert.equal(request.path, `/studio/contents/${content.id}/ai-analysis`);
  assert.equal(request.options.method, "POST");
  assert.deepEqual(request.options.headers, {
    "X-CSRFToken": "csrf",
    "X-Auth-Context": "context",
    "X-Expected-Revision": "5",
    "Idempotency-Key": content.id,
  });
  assert.equal(Object.hasOwn(request.options, "body"), false);
});

test("AI readiness fails closed and does not issue requests", async () => {
  assert.equal(aiAvailable(), false);
  assert.equal(
    aiAvailable({ backendReady: true, ownerAuthorized: true }),
    false,
  );
  let called = false;
  const previous = globalThis.fetch;
  globalThis.fetch = async () => {
    called = true;
    throw new Error("unexpected request");
  };
  try {
    await assert.rejects(
      analyzeImage({ content, context: "context", userId: "user" }),
      { code: "AI_DISABLED" },
    );
    assert.equal(called, false);
  } finally {
    globalThis.fetch = previous;
  }
});
test("valid and empty analyses are accepted without changing the source", () => {
  const input = valid();
  const original = structuredClone(input);
  assert.deepEqual(validateAnalysis(input, content, limits), original);
  assert.deepEqual(input, original);
  assert.equal(
    validateAnalysis({ ...valid(), recommendations: [] }, content, limits)
      .recommendations.length,
    0,
  );
});

test("an accepted recommendation produces an ordinary section payload", () => {
  const input = valid();
  validateAnalysis(input, content, limits);
  assert.deepEqual(recommendationSectionPayload(input.recommendations[0]), {
    selection: {
      kind: "image_region",
      rect: { x: 10, y: 400, width: 100, height: 100 },
    },
    price_minor: 1000,
  });
});
test("rejects stale content, invalid identifiers, score, price and currency", () => {
  for (const change of [
    (a) => {
      a.revision++;
    },
    (a) => {
      a.content_id = "wrong";
    },
    (a) => {
      a.recommendations[0].id = "bad";
    },
    (a) => {
      a.recommendations[0].score = 101;
    },
    (a) => {
      a.recommendations[0].suggested_price_minor = 0;
    },
    (a) => {
      a.recommendations[0].currency = "USD";
    },
  ]) {
    const input = valid();
    change(input);
    assert.throws(() => validateAnalysis(input, content, limits));
  }
});
test("rejects invalid, overlapping, fractional and out-of-bounds geometry", () => {
  for (const rect of [
    { x: -1, y: 0, width: 4, height: 4 },
    { x: 1.5, y: 0, width: 4, height: 4 },
    { x: 0, y: 0, width: 0, height: 4 },
    { x: 1199, y: 0, width: 2, height: 4 },
    { x: 100, y: 50, width: 10, height: 10 },
  ]) {
    const input = valid();
    input.recommendations[0].selection.rect = rect;
    assert.throws(() => validateAnalysis(input, content, limits));
  }
});
test("rejects malformed batches while permitting overlapping advisory alternatives", () => {
  const input = valid();
  input.recommendations.push({
    ...structuredClone(input.recommendations[0]),
    id: "00000000-0000-4000-8000-000000000093",
  });
  assert.equal(
    validateAnalysis(input, content, limits).recommendations.length,
    2,
  );
  input.recommendations[1].reason = "";
  assert.throws(() => validateAnalysis(input, content, limits));
});

test("accepted recommendation carries an explicitly edited section name", () => {
  const item = valid().recommendations[0];
  assert.equal(recommendationSectionPayload(item, "Selected detail").name, "Selected detail");
});

test("confirmed acceptance retains only compatible suggestions at the new revision", async () => {
  const { reconcileAcceptedRecommendation } = await import("../utils/reconcileRecommendations.js");
  const first = valid().recommendations[0];
  const second = { ...first, id: "00000000-0000-4000-8000-000000000093", selection: { kind: "image_region", rect: { x: 250, y: 400, width: 50, height: 50 } } };
  const overlapping = { ...first, id: "00000000-0000-4000-8000-000000000094" };
  const before = structuredClone(content);
  const after = structuredClone(before);
  after.revision++;
  const section = { id: "00000000-0000-4000-8000-000000000095", content_id: before.id, selection: first.selection, currency: "INR", price_minor: first.suggested_price_minor };
  after.sections.push(section);
  const analysis = { content_id: before.id, revision: before.revision, recommendations: [first, second, overlapping] };
  const next = reconcileAcceptedRecommendation(analysis, first, before, after, section.id);
  assert.equal(next.revision, after.revision);
  assert.deepEqual(next.recommendations.map((item) => item.id), [second.id]);
  assert.equal(reconcileAcceptedRecommendation(analysis, first, before, { ...after, revision: after.revision + 1 }, section.id), null);
  assert.equal(reconcileAcceptedRecommendation(analysis, first, before, after, "wrong"), null);
});
