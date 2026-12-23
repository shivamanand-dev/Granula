// Illustrative records only: these are not purchases or entitlements for the signed-in user.
export const MOCK_PURCHASES = [
  ["p01", "post-001", "s01", "section", 900, "2026-12-22T12:00:00Z"],
  ["p02", "post-001", "s02", "section", 1200, "2026-12-23T09:00:00Z"],
  ["p03", "post-002", "r01", "region", 1900, "2026-12-21T10:00:00Z"],
  ["p04", "post-002", "r02", "region", 2400, "2026-12-21T10:05:00Z"],
  ["p05", "post-003", "s03", "section", 1500, "2026-12-19T12:00:00Z"],
  ["p06", "post-004", "r03", "region", 2900, "2026-12-18T12:00:00Z"],
  ["p07", "post-005", "s04", "section", 2500, "2026-12-17T12:00:00Z"],
  ["p08", "post-005", "s05", "section", 3000, "2026-12-16T12:00:00Z"],
  ["p09", "post-011", "s06", "section", 1500, "2026-12-15T12:00:00Z"],
  ["p10", "post-011", "s07", "section", 1200, "2026-12-14T12:00:00Z"],
  ["p11", "post-011", "s08", "section", 1000, "2026-12-13T12:00:00Z"],
].map(([id, postId, unitId, unitType, amountPaise, purchasedAt]) => ({
  id,
  postId,
  unitId,
  unitType,
  amountPaise,
  currency: "INR",
  purchasedAt,
  status: "succeeded",
}));
