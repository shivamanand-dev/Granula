import {
  updateTextSection,
  deleteTextSection,
  getOwnedBlog,
} from "../services/blog.service.js";
import {
  rangesOverlap,
  sameTextSelection,
  validateTextRange,
  validateSectionRanges,
} from "./blogDocument.js";
import { parsePricePaise } from "./price.js";
import { $removeMonetization } from "./annotations.js";
import { $restoreBlogDocument } from "./lexicalDocument.js";

export function reconcileSectionHighlights(
  editor,
  mode,
  id,
  document,
  blockIds,
  sections,
) {
  if (mode === "price") return;
  editor.update(
    () => {
      if (mode === "remove") $removeMonetization(id);
      else $restoreBlogDocument(document, blockIds, sections);
    },
    { discrete: true },
  );
}

export function sectionChange(
  dialog,
  section,
  document,
  sections,
  frozen,
  limits,
) {
  if (!section) throw new Error("This premium section is no longer available.");
  if (frozen && dialog.mode !== "price")
    throw new Error("Published selections are permanently locked.");
  if (dialog.mode === "remove") return null;
  if (dialog.mode === "price") {
    const price = dialog.price.trim() ? parsePricePaise(dialog.price) : null;
    if (price === null && frozen)
      throw new Error("Enter a price for this published section.");
    if (price !== null && limits && (price < limits.min || price > limits.max))
      throw new Error("This price is outside the current INR pricing limits.");
    return { price_minor: price };
  }
  const { range, text } = dialog;
  if (validateTextRange(document, range, { minimumWords: 3 }).text !== text)
    throw new Error("The saved passage changed. Select the replacement again.");
  if (
    sections.some(
      (item) =>
        item.id !== section.id &&
        rangesOverlap(document, item.selection.range, range),
    )
  )
    throw new Error("This selection overlaps another premium section.");
  return { selection: { kind: "text", range } };
}

export async function persistSectionChange(contentId, section, body, options) {
  const matches = (value) =>
    value?.id === section.id &&
    value.content_id === contentId &&
    value.currency === "INR" &&
    sameTextSelection(value.selection, body?.selection ?? section.selection) &&
    value.price_minor ===
      (body && Object.hasOwn(body, "price_minor")
        ? body.price_minor
        : section.price_minor);
  try {
    if (body === null)
      return {
        ...(await deleteTextSection(contentId, section.id, options)),
        section: null,
      };
    const result = await updateTextSection(
      contentId,
      section.id,
      body,
      options,
    );
    if (!matches(result.section))
      throw new Error("Unexpected section response.");
    return result;
  } catch (error) {
    options.signal?.throwIfAborted();
    if ([400, 401, 403, 429].includes(error.status)) throw error;
    let latest;
    try {
      latest = await getOwnedBlog(contentId, options);
    } catch (cause) {
      throw new Error("The latest owner state could not be retrieved.", {
        cause,
      });
    }
    validateSectionRanges(latest.document, latest.sections);
    const current = latest.sections.find((item) => item.id === section.id);
    const applied =
      latest.revision > options.expectedRevision &&
      (body === null ? !current : matches(current));
    return { latest, applied };
  }
}
