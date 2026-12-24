import { allowedRect } from "../geometry/rectangles.js";
import { validPrice } from "../utils/pricing.js";
import { editorCapabilities } from "../utils/editorCapabilities.js";

export const initialHistory = {
  past: [],
  present: [],
  future: [],
  dimensions: null,
  status: "draft",
  firstPublishedAt: null,
};
export function validRegionSet(regions, dimensions) {
  if (!dimensions || !Array.isArray(regions)) return false;
  const ids = new Set();
  return regions.every((region) => {
    if (
      !region?.localId ||
      ids.has(region.localId) ||
      region.selection?.kind !== "image_region" ||
      !validPrice(region.price_minor)
    )
      return false;
    ids.add(region.localId);
    return allowedRect(
      region.selection.rect,
      regions,
      dimensions,
      region.localId,
    );
  });
}
export function regionHistory(state, action) {
  const capabilities = editorCapabilities(state);
  if (action.type === "undo")
    return capabilities.geometry &&
      state.past.length &&
      validRegionSet(state.past.at(-1), state.dimensions)
      ? {
          ...state,
          past: state.past.slice(0, -1),
          present: state.past.at(-1),
          future: [state.present, ...state.future],
        }
      : state;
  if (action.type === "redo")
    return capabilities.geometry &&
      state.future.length &&
      validRegionSet(state.future[0], state.dimensions)
      ? {
          ...state,
          past: [...state.past, state.present],
          present: state.future[0],
          future: state.future.slice(1),
        }
      : state;
  if (action.type === "reset")
    return capabilities.replaceSource
      ? { ...initialHistory, dimensions: action.dimensions || null }
      : state;
  if (action.type === "add" && !capabilities.geometry) return state;
  if (action.type === "remove" && !capabilities.deleteRegion) return state;
  if (
    action.type === "update" &&
    !capabilities.geometry &&
    (Object.keys(action.patch).some((key) => key !== "price_minor") ||
      action.patch.price_minor === null)
  )
    return state;
  if (
    action.type === "update" &&
    ((!capabilities.geometry && action.patch.selection) ||
      (!capabilities.price && Object.hasOwn(action.patch, "price_minor")))
  )
    return state;
  let next = state.present;
  if (action.type === "add") next = [...next, action.region];
  if (action.type === "update")
    next = next.map((region) =>
      region.localId === action.id ? { ...region, ...action.patch } : region,
    );
  if (action.type === "remove")
    next = next.filter((region) => region.localId !== action.id);
  if (
    JSON.stringify(next) === JSON.stringify(state.present) ||
    !validRegionSet(next, state.dimensions)
  )
    return state;
  return {
    ...state,
    past: [...state.past, state.present],
    present: next,
    future: [],
  };
}
