import { validRect, overlaps } from "../geometry/rectangles.js";
import { editorCapabilities } from "../utils/editorCapabilities.js";

const sectionValue = (section) => {
  if (!section) return undefined;
  const { x, y, width, height } = section.selection.rect;
  return {
    id: section.id,
    selection: { kind: "image_region", rect: { x, y, width, height } },
    price_minor: section.price_minor,
  };
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const emptyServerHistory = () => ({ undo: [], redo: [] });

/** Derive a single confirmed section transition, never a speculative one. */
export function historyFromSnapshots(before, after) {
  if (!before || !after || before.id !== after.id) return null;
  const ids = new Set([
    ...before.sections.map((x) => x.id),
    ...after.sections.map((x) => x.id),
  ]);
  const changes = [...ids]
    .map((id) => ({
      before: sectionValue(before.sections.find((x) => x.id === id)),
      after: sectionValue(after.sections.find((x) => x.id === id)),
    }))
    .filter((x) => !same(x.before, x.after));
  if (changes.length !== 1) return null;
  return { contentId: before.id, ...changes[0] };
}

/** Revalidate the exact expected state and current lifecycle before an inverse write. */
export function planHistory(entry, direction, content) {
  if (
    !entry ||
    entry.contentId !== content?.id ||
    !["undo", "redo"].includes(direction)
  )
    throw new Error("History no longer matches this image.");
  const expected = direction === "undo" ? entry.after : entry.before;
  const desired = direction === "undo" ? entry.before : entry.after;
  const capabilities = editorCapabilities({
    status: content.status,
    firstPublishedAt: content.first_published_at,
  });
  const id = expected?.id || desired?.id;
  const current = content.sections.find((section) => section.id === id);
  if (!same(sectionValue(current), expected))
    throw new Error(
      "This region changed on the server. Review the latest version before using history.",
    );
  if (!expected && desired) {
    if (!capabilities.geometry)
      throw new Error("Published region membership cannot be changed.");
    if (
      !validRect(
        desired.selection.rect,
        content.image.width,
        content.image.height,
      ) ||
      content.sections.some((section) =>
        overlaps(section.selection.rect, desired.selection.rect),
      )
    )
      throw new Error("The previous region would overlap another region.");
    return {
      method: "create",
      id,
      body: { selection: desired.selection, price_minor: desired.price_minor },
    };
  }
  if (expected && !desired) {
    if (!capabilities.deleteRegion)
      throw new Error("Published regions cannot be removed.");
    return { method: "delete", id };
  }
  if (!expected || !desired)
    throw new Error("This history action is unavailable.");
  const geometryChanged = !same(expected.selection, desired.selection);
  const priceChanged = expected.price_minor !== desired.price_minor;
  if (geometryChanged && !capabilities.geometry)
    throw new Error("Published region geometry cannot be changed.");
  if (
    priceChanged &&
    (!capabilities.price ||
      (!capabilities.geometry && desired.price_minor === null))
  )
    throw new Error("This price cannot be restored after publication.");
  if (
    desired.price_minor !== null &&
    (!Number.isSafeInteger(desired.price_minor) || desired.price_minor <= 0)
  )
    throw new Error("The stored price is invalid.");
  if (
    geometryChanged &&
    (!validRect(
      desired.selection.rect,
      content.image.width,
      content.image.height,
    ) ||
      content.sections.some(
        (section) =>
          section.id !== id &&
          overlaps(section.selection.rect, desired.selection.rect),
      ))
  )
    throw new Error("The previous geometry would overlap another region.");
  return {
    method: "update",
    id,
    body: {
      ...(geometryChanged ? { selection: desired.selection } : {}),
      ...(priceChanged ? { price_minor: desired.price_minor } : {}),
    },
  };
}

/** Confirm the server applied exactly the planned inverse, including new IDs. */
export function resolveHistoryResult(plan, before, after) {
  const change = historyFromSnapshots(before, after);
  if (!change)
    throw new Error("The server returned additional or missing changes.");
  if (plan.method === "create") {
    if (
      change.before ||
      !change.after ||
      !same(change.after.selection, plan.body.selection) ||
      change.after.price_minor !== plan.body.price_minor
    )
      throw new Error("The recreated region did not match the request.");
    return change.after.id;
  }
  if (plan.method === "delete") {
    if (change.before?.id !== plan.id || change.after)
      throw new Error("The server did not confirm the intended deletion.");
    return plan.id;
  }
  if (change.before?.id !== plan.id || change.after?.id !== plan.id)
    throw new Error("The server updated an unexpected region.");
  const expectedSelection = plan.body.selection || change.before.selection;
  const expectedPrice = Object.hasOwn(plan.body, "price_minor")
    ? plan.body.price_minor
    : change.before.price_minor;
  if (
    !same(change.after.selection, expectedSelection) ||
    change.after.price_minor !== expectedPrice
  )
    throw new Error("The server did not confirm the intended change.");
  return plan.id;
}

/** Remap recreated server IDs across both stacks; never reuse a deleted UUID. */
export function advanceHistory(history, direction, oldId, newId) {
  const source = direction === "undo" ? "undo" : "redo";
  const destination = direction === "undo" ? "redo" : "undo";
  const remap = (entry) => ({
    ...entry,
    before: entry.before && {
      ...entry.before,
      id: entry.before.id === oldId ? newId : entry.before.id,
    },
    after: entry.after && {
      ...entry.after,
      id: entry.after.id === oldId ? newId : entry.after.id,
    },
  });
  const sourceEntries = history[source].map(remap);
  const destinationEntries = history[destination].map(remap);
  const entry = sourceEntries.pop();
  return {
    ...history,
    [source]: sourceEntries,
    [destination]: [...destinationEntries, entry],
  };
}
