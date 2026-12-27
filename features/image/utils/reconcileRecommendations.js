import { allowedRect } from "../geometry/rectangles.js";

export function reconcileAcceptedRecommendation(analysis, accepted, before, after, confirmedSectionId) {
  const sameRect = (a, b) => ["x", "y", "width", "height"].every((key) => a?.[key] === b?.[key]);
  if (!analysis || analysis.revision !== before?.revision || after?.id !== before.id || after.revision !== before.revision + 1 || after.type !== "image" || after.status !== before.status || after.title !== before.title || after.description !== before.description || after.category !== before.category || after.image?.id !== before.image?.id || after.image?.digest !== before.image?.digest || after.image?.width !== before.image?.width || after.image?.height !== before.image?.height || after.sections.length !== before.sections.length + 1) return null;
  if (!before.sections.every((old) => after.sections.some((next) => next.id === old.id && next.price_minor === old.price_minor && next.currency === old.currency && next.name === old.name && sameRect(next.selection?.rect, old.selection?.rect)))) return null;
  const added = after.sections.filter((item) => !before.sections.some((old) => old.id === item.id));
  if (added.length !== 1 || !confirmedSectionId || added[0].id !== confirmedSectionId || added[0].price_minor !== accepted.suggested_price_minor || !sameRect(added[0].selection?.rect, accepted.selection.rect)) return null;
  const regions = after.sections.map((section) => ({ localId: section.id, selection: section.selection }));
  const remaining = analysis.recommendations.filter((item) => item.id !== accepted.id && allowedRect(item.selection.rect, regions, after.image));
  return { ...analysis, revision: after.revision, outcome: remaining.length ? "recommended" : "empty", recommendations: remaining };
}
