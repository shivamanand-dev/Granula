const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function publicationRecords(records, ownerId) {
  const seen = new Set();
  return records.filter((item) => {
    if (
      !UUID.test(item?.id || "") ||
      typeof item.title !== "string" ||
      seen.has(item.id) ||
      item.creator?.id !== ownerId ||
      item.status !== "published" ||
      !["blog", "image"].includes(item.type)
    )
      return false;
    seen.add(item.id);
    return true;
  });
}

export function purchaseRecords(records) {
  const groups = new Map();
  const seen = new Set();
  for (const item of records) {
    if (
      !item?.entitlement_id ||
      !item.section_id ||
      !item.content_id ||
      typeof item.content_title !== "string" ||
      !["blog", "image"].includes(item.content_type) ||
      item.currency !== "INR" ||
      !Number.isSafeInteger(item.amount_minor) ||
      item.amount_minor < 0 ||
      !Number.isFinite(Date.parse(item.granted_at))
    )
      continue;
    const key = `${item.content_id}:${item.section_id}`;
    if (seen.has(item.entitlement_id) || seen.has(key)) continue;
    seen.add(item.entitlement_id);
    seen.add(key);
    let group = groups.get(item.content_id);
    if (!group) {
      group = {
        id: item.content_id,
        type: item.content_type,
        title: item.content_title,
        creator: item.creator,
        status: item.content_status,
        purchasedUnitIds: [],
        paidPaise: 0,
        lastPurchasedAt: item.granted_at,
      };
      groups.set(item.content_id, group);
    }
    group.purchasedUnitIds.push(item.section_id);
    group.paidPaise += item.amount_minor;
    if (!Number.isSafeInteger(group.paidPaise))
      throw new Error("Purchase total is too large to display.");
    if (Date.parse(item.granted_at) > Date.parse(group.lastPurchasedAt))
      group.lastPurchasedAt = item.granted_at;
  }
  return [...groups.values()];
}

export function selectLibraryItems(items, { type, query, sort, view }) {
  const term = query.trim().toLocaleLowerCase();
  const dateKey = view === "publications" ? "published_at" : "lastPurchasedAt";
  return items
    .filter(
      (item) =>
        (type === "all" || item.type === type) &&
        [
          item.title,
          item.description,
          item.category,
          item.creator?.display_name,
        ].some(
          (value) =>
            typeof value === "string" &&
            value.toLocaleLowerCase().includes(term),
        ),
    )
    .sort((a, b) => {
      if (sort === "title-asc" || sort === "title-desc") {
        const result = (a.title || "").localeCompare(b.title || "");
        return (
          (sort === "title-asc" ? result : -result) || a.id.localeCompare(b.id)
        );
      }
      const aTime = Date.parse(a[dateKey]);
      const bTime = Date.parse(b[dateKey]);
      if (!Number.isFinite(aTime))
        return Number.isFinite(bTime) ? 1 : a.id.localeCompare(b.id);
      if (!Number.isFinite(bTime)) return -1;
      return (
        (sort === "oldest" ? aTime - bTime : bTime - aTime) ||
        a.id.localeCompare(b.id)
      );
    });
}
