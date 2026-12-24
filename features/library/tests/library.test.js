import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregatePurchases,
  filterLibrary,
  paginateLibrary,
  summarizeLibrary,
} from "../utils/libraryAggregation.js";
import { LIBRARY_TYPES } from "../config/library.config.js";

const posts = [
  {
    id: "a",
    type: "blog",
    title: "A story",
    category: "Design",
    excerpt: "Quiet ideas",
    creator: { name: "Mira" },
    premiumPartCount: 3,
  },
  {
    id: "b",
    type: "image",
    title: "Blue hour",
    category: "Nature",
    excerpt: "Mountain light",
    creator: { name: "Arjun" },
    premiumPartCount: 1,
  },
];
const purchase = (
  id,
  postId,
  unitId,
  amountPaise,
  purchasedAt,
  status = "succeeded",
) => ({
  id,
  postId,
  unitId,
  amountPaise,
  purchasedAt,
  status,
  currency: "INR",
  unitType: postId === "a" ? "section" : "region",
});
const records = [
  purchase("one", "a", "s1", 900, "2026-12-01T00:00:00Z"),
  purchase("two", "a", "s2", 1200, "2026-12-03T00:00:00Z"),
  purchase("three", "b", "r1", 1900, "2026-12-02T00:00:00Z"),
];

test("successful purchases group by post and count partial and full ownership", () => {
  const result = aggregatePurchases(posts, [
    ...records,
    purchase("failed", "a", "s3", 2000, "2026-12-04T00:00:00Z", "failed"),
  ]);
  assert.equal(result.length, 2);
  assert.equal(result[0].purchasedUnitIds.length, 2);
  assert.equal(result[0].premiumPartCount, 3);
  assert.equal(result[1].purchasedUnitIds.length, result[1].premiumPartCount);
  assert.equal(result[0].lastPurchasedAt, "2026-12-03T00:00:00Z");
});

test("duplicate records and duplicate units do not inflate historical spending", () => {
  const duplicateUnit = purchase(
    "other",
    "a",
    "s1",
    900,
    "2026-12-05T00:00:00Z",
  );
  const grouped = aggregatePurchases(posts, [
    ...records,
    records[0],
    duplicateUnit,
  ]);
  assert.deepEqual(summarizeLibrary(grouped), {
    purchasedPosts: 2,
    unlockedUnits: 3,
    totalPaidPaise: 4000,
  });
});

test("filtering combines type and case-insensitive public search", () => {
  const grouped = aggregatePurchases(posts, records);
  assert.deepEqual(
    filterLibrary(grouped, { type: "image", query: "MOUNTAIN" }).map(
      (post) => post.id,
    ),
    ["b"],
  );
  assert.deepEqual(
    filterLibrary(grouped, { type: "blog", query: "arjun" }),
    [],
  );
  assert.deepEqual(
    filterLibrary(grouped, { query: "design" }).map((post) => post.id),
    ["a"],
  );
});

test("sorts by most recent purchase and title in both directions", () => {
  const grouped = aggregatePurchases(posts, records);
  for (const [sort, ids] of [
    ["recent", ["a", "b"]],
    ["oldest", ["b", "a"]],
    ["title-asc", ["a", "b"]],
    ["title-desc", ["b", "a"]],
  ]) {
    assert.deepEqual(
      filterLibrary(grouped, { sort }).map((post) => post.id),
      ids,
    );
  }
});

test("empty libraries and unmatched filters remain distinguishable", () => {
  assert.deepEqual(summarizeLibrary(aggregatePurchases(posts, [])), {
    purchasedPosts: 0,
    unlockedUnits: 0,
    totalPaidPaise: 0,
  });
  const grouped = aggregatePurchases(posts, records);
  assert.equal(summarizeLibrary(grouped).purchasedPosts, 2);
  assert.deepEqual(filterLibrary(grouped, { query: "not present" }), []);
});

test("pagination advances without duplicating or recycling posts", () => {
  const fixture = Array.from({ length: 15 }, (_, index) => ({
    id: String(index),
  }));
  const first = paginateLibrary(fixture, 0, 9);
  const second = paginateLibrary(fixture, first.nextCursor, 6);
  assert.equal(first.posts.length, 9);
  assert.equal(second.posts.length, 6);
  assert.equal(second.hasMore, false);
  assert.equal(
    new Set([...first.posts, ...second.posts].map((post) => post.id)).size,
    15,
  );
});

test("video and audio remain disabled and cannot be filtered", () => {
  assert.ok(
    LIBRARY_TYPES.filter((item) => ["video", "audio"].includes(item.id)).every(
      (item) => item.disabled,
    ),
  );
  assert.deepEqual(
    filterLibrary(aggregatePurchases(posts, records), { type: "video" }),
    [],
  );
});
