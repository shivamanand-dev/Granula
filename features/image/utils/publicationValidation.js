import { validRect, overlaps } from "../geometry/rectangles.js";

/** Do not show transient checklist errors while a confirmed submission runs. */
export function visiblePublicationIssues(issues, busy) {
  return busy ? [] : issues;
}

export function publicationIssues(
  content,
  { userId, status, busy, previewRevision, pendingInput } = {},
) {
  const issues = [];
  if (
    !content ||
    content.type !== "image" ||
    content.creator?.id !== userId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      content.id || "",
    )
  )
    return ["Open an authorized saved image draft."];
  if (
    !Number.isSafeInteger(content.revision) ||
    content.revision < 1 ||
    !["draft", "unpublished"].includes(content.status)
  )
    issues.push("Reload an eligible image and its current revision.");
  if (!content.title?.trim()) issues.push("Add a title.");
  if (
    !Number.isSafeInteger(content.image?.width) ||
    content.image.width < 1 ||
    !Number.isSafeInteger(content.image?.height) ||
    content.image.height < 1
  )
    issues.push("The canonical image dimensions are unavailable.");
  if (!Array.isArray(content.sections))
    return [...issues, "Reload the saved regions."];
  if (
    content.sections.some(
      (item) =>
        item.currency !== "INR" ||
        !Number.isSafeInteger(item.price_minor) ||
        item.price_minor <= 0,
    )
  )
    issues.push("Set a positive price for every premium region.");
  if (
    content.sections.some(
      (item, i) =>
        item.selection?.kind !== "image_region" ||
        !validRect(
          item.selection.rect,
          content.image?.width,
          content.image?.height,
        ) ||
        content.sections
          .slice(0, i)
          .some(
            (other) =>
              other.selection?.rect &&
              item.selection?.rect &&
              overlaps(other.selection.rect, item.selection.rect),
          ),
    )
  )
    issues.push("Resolve invalid or overlapping regions.");
  if (busy || status !== "Saved" || pendingInput)
    issues.push("Save or resolve pending changes before publishing.");
  if (previewRevision !== content.revision)
    issues.push("Open the current secure preview before publishing.");
  return issues;
}
