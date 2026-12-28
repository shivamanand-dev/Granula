import { allowedRect } from "../geometry/rectangles.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const exact = (object, keys) =>
  object &&
  typeof object === "object" &&
  !Array.isArray(object) &&
  Object.keys(object).length === keys.length &&
  keys.every((key) => Object.hasOwn(object, key));
const text = (value, max, required) =>
  typeof value === "string" &&
  value.length <= max &&
  (!required || value.length > 0);
export function recommendationSectionPayload(item, name) {
  const { x, y, width, height } = item.selection.rect;
  return {
    selection: { kind: "image_region", rect: { x, y, width, height } },
    price_minor: item.suggested_price_minor,
    ...(name ? { name } : {}),
  };
}
export function validateAnalysis(data, content, limits) {
  const fail = () => {
    throw new Error("AI recommendations could not be validated.");
  };
  if (
    !exact(data, ["content_id", "revision", "recommendations"]) ||
    data.content_id !== content?.id ||
    data.revision !== content?.revision ||
    !Number.isSafeInteger(limits?.max_ai_recommendations) ||
    limits.max_ai_recommendations < 1 ||
    !Number.isSafeInteger(limits?.min_price_minor) ||
    limits.min_price_minor < 1 ||
    !Number.isSafeInteger(limits?.max_price_minor) ||
    limits.max_price_minor < limits.min_price_minor ||
    !Array.isArray(data.recommendations) ||
    data.recommendations.length > limits.max_ai_recommendations
  )
    fail();
  const existing = content.sections.map((section) => ({
    localId: section.id,
    selection: section.selection,
  }));
  const ids = new Set();
  for (const item of data.recommendations) {
    if (
      !exact(item, [
        "id",
        "selection",
        "description",
        "score",
        "reason",
        "suggested_price_minor",
        "currency",
        "price_reason",
      ]) ||
      !UUID.test(item.id) ||
      ids.has(item.id) ||
      !exact(item.selection, ["kind", "rect"]) ||
      item.selection.kind !== "image_region" ||
      !exact(item.selection.rect, ["x", "y", "width", "height"]) ||
      !allowedRect(item.selection.rect, existing, content.image) ||
      !Number.isInteger(item.score) ||
      item.score < 0 ||
      item.score > 100 ||
      !Number.isSafeInteger(item.suggested_price_minor) ||
      item.suggested_price_minor < limits.min_price_minor ||
      item.suggested_price_minor > limits.max_price_minor ||
      item.currency !== "INR" ||
      !text(item.description, 300, false) ||
      !text(item.reason, 1000, true) ||
      !text(item.price_reason, 1000, true)
    )
      fail();
    ids.add(item.id);
  }
  return data;
}
