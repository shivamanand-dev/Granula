import { validRect } from "../geometry/rectangles.js";
import { validPrice } from "../utils/pricing.js";
import { allowedRect } from "../geometry/rectangles.js";

/** Strip local-only identifiers before creating a future SectionWrite payload. */
export function toSectionWrite(region, dimensions) {
  if (
    region?.selection?.kind !== "image_region" ||
    !validRect(region.selection.rect, dimensions?.width, dimensions?.height) ||
    !validPrice(region.price_minor)
  )
    throw new Error("Invalid image section.");
  const { x, y, width, height } = region.selection.rect;
  return {
    selection: { kind: "image_region", rect: { x, y, width, height } },
    price_minor: region.price_minor,
  };
}

/** Validate transient advisory data against its source revision and existing regions. */
export function recommendationToLocal(
  recommendation,
  sourceRevision,
  currentRevision,
  regions,
  dimensions,
  localId,
) {
  if (
    !Number.isSafeInteger(sourceRevision) ||
    sourceRevision < 1 ||
    sourceRevision !== currentRevision ||
    !localId ||
    !recommendation?.id ||
    recommendation.selection?.kind !== "image_region" ||
    !allowedRect(recommendation.selection.rect, regions, dimensions) ||
    !Number.isInteger(recommendation.score) ||
    recommendation.score < 0 ||
    recommendation.score > 100 ||
    recommendation.currency !== "INR" ||
    !validPrice(recommendation.suggested_price_minor) ||
    recommendation.suggested_price_minor === null ||
    typeof recommendation.reason !== "string" ||
    !recommendation.reason ||
    typeof recommendation.price_reason !== "string" ||
    !recommendation.price_reason ||
    typeof recommendation.description !== "string"
  )
    throw new Error("Invalid or stale recommendation.");
  return {
    localId,
    selection: {
      kind: "image_region",
      rect: { ...recommendation.selection.rect },
    },
    price_minor: recommendation.suggested_price_minor,
  };
}
