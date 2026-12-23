/** Aggregate illustrative successful purchases without duplicating posts, units or charges. */
export function aggregatePurchases(posts, purchases) {
  const byId = new Map(posts.map((post) => [post.id, post]));
  const groups = new Map();
  const seenPurchases = new Set();
  const seenUnits = new Set();
  const ordered = [...purchases].sort(
    (a, b) =>
      String(a.purchasedAt).localeCompare(String(b.purchasedAt)) ||
      String(a.id).localeCompare(String(b.id)),
  );
  for (const purchase of ordered) {
    const post = byId.get(purchase.postId);
    if (
      purchase.status !== "succeeded" ||
      !post ||
      !purchase.id ||
      !purchase.unitId ||
      purchase.currency !== "INR" ||
      !Number.isSafeInteger(purchase.amountPaise) ||
      purchase.amountPaise < 0 ||
      !Number.isFinite(Date.parse(purchase.purchasedAt)) ||
      purchase.unitType !== (post.type === "blog" ? "section" : "region")
    )
      continue;
    const unitKey = `${purchase.postId}:${purchase.unitId}`;
    if (seenPurchases.has(purchase.id) || seenUnits.has(unitKey)) continue;
    seenPurchases.add(purchase.id);
    seenUnits.add(unitKey);
    const group = groups.get(post.id) || {
      ...post,
      purchasedUnitIds: [],
      paidPaise: 0,
      lastPurchasedAt: purchase.purchasedAt,
    };
    if (!Number.isSafeInteger(group.paidPaise + purchase.amountPaise))
      throw new Error("Purchase total exceeds the supported range.");
    group.purchasedUnitIds.push(purchase.unitId);
    group.paidPaise += purchase.amountPaise;
    if (Date.parse(purchase.purchasedAt) > Date.parse(group.lastPurchasedAt))
      group.lastPurchasedAt = purchase.purchasedAt;
    groups.set(post.id, group);
  }
  return [...groups.values()];
}

export function summarizeLibrary(posts) {
  return posts.reduce(
    (summary, post) => {
      summary.purchasedPosts += 1;
      summary.unlockedUnits += post.purchasedUnitIds.length;
      summary.totalPaidPaise += post.paidPaise;
      if (!Number.isSafeInteger(summary.totalPaidPaise))
        throw new Error("Library total exceeds the supported range.");
      return summary;
    },
    { purchasedPosts: 0, unlockedUnits: 0, totalPaidPaise: 0 },
  );
}

export function filterLibrary(
  posts,
  { type = "all", query = "", sort = "recent" } = {},
) {
  if (!["all", "blog", "image"].includes(type)) return [];
  const term = query.trim().toLocaleLowerCase();
  return posts
    .filter(
      (post) =>
        (type === "all" || post.type === type) &&
        [post.title, post.creator.name, post.category, post.excerpt].some(
          (value) => value?.toLocaleLowerCase().includes(term),
        ),
    )
    .sort((a, b) => {
      if (sort === "title-asc")
        return a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
      if (sort === "title-desc")
        return b.title.localeCompare(a.title) || a.id.localeCompare(b.id);
      const difference =
        Date.parse(a.lastPurchasedAt) - Date.parse(b.lastPurchasedAt);
      return (
        (sort === "oldest" ? difference : -difference) ||
        a.id.localeCompare(b.id)
      );
    });
}

export function paginateLibrary(posts, cursor = 0, pageSize = 9) {
  const offset = Number.isSafeInteger(cursor) && cursor >= 0 ? cursor : 0;
  const limit = Number.isSafeInteger(pageSize)
    ? Math.max(1, Math.min(pageSize, 30))
    : 9;
  const end = Math.min(offset + limit, posts.length);
  return {
    posts: posts.slice(offset, end),
    hasMore: end < posts.length,
    nextCursor: end < posts.length ? end : null,
  };
}
