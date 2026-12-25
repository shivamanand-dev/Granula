import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  advanceHistory,
  historyFromSnapshots,
  planHistory,
  resolveHistoryResult,
} from "../state/serverHistory.js";

const { scenario } = JSON.parse(
  readFileSync(
    new URL(
      "../../../docs/endpoints/Granula_API_mock_fixtures.json",
      import.meta.url,
    ),
  ),
);
const original = scenario.image_draft;
const clone = () => structuredClone(original);
test("undo and redo update an existing region only from its confirmed state", () => {
  const before = clone();
  const after = clone();
  after.sections[0].price_minor = 1500;
  const entry = historyFromSnapshots(before, after);
  assert.deepEqual(planHistory(entry, "undo", after), {
    method: "update",
    id: before.sections[0].id,
    body: { price_minor: before.sections[0].price_minor },
  });
  assert.deepEqual(planHistory(entry, "redo", before), {
    method: "update",
    id: before.sections[0].id,
    body: { price_minor: 1500 },
  });
  after.sections[0].price_minor = 999;
  assert.throws(() => planHistory(entry, "undo", after));
});
test("recreated IDs are propagated across history without reusing deleted UUIDs", () => {
  const before = clone();
  const after = clone();
  after.sections.shift();
  const entry = historyFromSnapshots(before, after);
  const plan = planHistory(entry, "undo", after);
  assert.equal(plan.method, "create");
  const newId = "00000000-0000-4000-8000-000000000099";
  const next = advanceHistory(
    { undo: [entry], redo: [] },
    "undo",
    plan.id,
    newId,
  );
  assert.equal(next.redo[0].before.id, newId);
  const recreated = structuredClone(after);
  recreated.sections.push({ ...before.sections[0], id: newId });
  assert.equal(resolveHistoryResult(plan, after, recreated), newId);
  assert.equal(planHistory(next.redo[0], "redo", recreated).id, newId);
});
test("history does not advance when the server returns an unexpected result", () => {
  const before = clone();
  const after = clone();
  after.sections[0].price_minor = 1500;
  const entry = historyFromSnapshots(before, after);
  const plan = planHistory(entry, "undo", after);
  const unexpected = structuredClone(before);
  unexpected.sections[0].price_minor = 700;
  assert.throws(() => resolveHistoryResult(plan, after, unexpected));
  assert.equal(
    resolveHistoryResult(plan, after, before),
    before.sections[0].id,
  );
});
test("history respects frozen geometry, non-null prices and new overlaps", () => {
  const before = clone();
  const after = clone();
  after.sections[0].selection.rect.x += 10;
  const entry = historyFromSnapshots(before, after);
  assert.throws(() =>
    planHistory(entry, "undo", {
      ...after,
      status: "unpublished",
      first_published_at: "2026-01-01T00:00:00Z",
    }),
  );
  const deleted = clone();
  deleted.sections.shift();
  const removed = historyFromSnapshots(before, deleted);
  deleted.sections.push({
    ...before.sections[0],
    id: "00000000-0000-4000-8000-000000000099",
  });
  assert.throws(() => planHistory(removed, "undo", deleted));
});
