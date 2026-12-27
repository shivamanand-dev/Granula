import test from "node:test";
import assert from "node:assert/strict";
import { createReviewSession, dismissReviewItem, confirmReviewAcceptance, reviewStatus } from "../utils/recommendationSession.js";
const items = [{ id: "one" }, { id: "two" }, { id: "three" }];
test("original empty and insufficient-source outcomes remain distinct", () => {
  assert.equal(reviewStatus(createReviewSession({ outcome: "empty", recommendations: [] })), "empty");
  assert.equal(reviewStatus(createReviewSession({ outcome: "insufficient_source", recommendations: [] })), "insufficient_source");
});
test("only confirmed acceptance advances the accepted count and tracks invalidation", () => {
  const initial = createReviewSession({ outcome: "recommended", recommendations: items });
  const one = confirmReviewAcceptance(initial, "one", [{ id: "two" }]);
  assert.deepEqual([one.originalCount, one.pendingIds.length, one.acceptedIds.length, one.invalidatedIds.length], [3, 1, 1, 1]);
  const complete = confirmReviewAcceptance(one, "two", []);
  assert.equal(reviewStatus(complete), "mixed-review");
  assert.equal(complete.originalOutcome, "recommended");
  assert.equal(confirmReviewAcceptance(complete, "two", []), complete);
});
test("all accepted, dismissed, mixed, stale and failed states do not become empty results", () => {
  let session = createReviewSession({ outcome: "recommended", recommendations: items.slice(0, 2) });
  let accepted = confirmReviewAcceptance(session, "one", [items[1]]);
  accepted = confirmReviewAcceptance(accepted, "two", []);
  assert.equal(reviewStatus(accepted), "all-accepted");
  let dismissed = dismissReviewItem(session, "one"); dismissed = dismissReviewItem(dismissed, "two");
  assert.equal(reviewStatus(dismissed), "all-dismissed");
  assert.equal(reviewStatus(dismissReviewItem(confirmReviewAcceptance(session, "one", [items[1]]), "two")), "mixed-review");
  assert.equal(reviewStatus(session, true), "stale");
  assert.equal(reviewStatus({ ...session, state: "failed" }), "failed");
});
