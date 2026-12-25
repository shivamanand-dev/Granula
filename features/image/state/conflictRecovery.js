import { validRect, overlaps } from "../geometry/rectangles.js";
import { editorCapabilities } from "../utils/editorCapabilities.js";

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function canReapplyIntent(intent, before, latest) {
  if (!intent || !before || before.id !== latest?.id) return false;
  const caps = editorCapabilities({
    status: latest.status,
    firstPublishedAt: latest.first_published_at,
  });
  const validPrice = (value) =>
    value === null || (Number.isSafeInteger(value) && value > 0);
  const available = (rect, ignore) =>
    validRect(rect, latest.image.width, latest.image.height) &&
    !latest.sections.some(
      (section) =>
        section.id !== ignore && overlaps(section.selection.rect, rect),
    );
  if (intent.kind === "metadata")
    return (
      caps.metadata &&
      Object.keys(intent.body).every((key) => equal(before[key], latest[key]))
    );
  if (intent.kind === "create")
    return (
      caps.geometry &&
      intent.body.selection?.kind === "image_region" &&
      validPrice(intent.body.price_minor) &&
      available(intent.body.selection.rect)
    );
  const old = before.sections.find((section) => section.id === intent.id);
  const current = latest.sections.find((section) => section.id === intent.id);
  if (!old || !current) return false;
  if (intent.kind === "delete")
    return (
      caps.deleteRegion &&
      equal(old.selection, current.selection) &&
      old.price_minor === current.price_minor
    );
  if (intent.kind !== "update") return false;
  if (
    Object.hasOwn(intent.body, "selection") &&
    (!caps.geometry ||
      !equal(old.selection, current.selection) ||
      intent.body.selection.kind !== "image_region" ||
      !available(intent.body.selection.rect, intent.id))
  )
    return false;
  if (
    Object.hasOwn(intent.body, "price_minor") &&
    (!caps.price ||
      old.price_minor !== current.price_minor ||
      !validPrice(intent.body.price_minor) ||
      (!caps.geometry && intent.body.price_minor === null))
  )
    return false;
  return true;
}
