import { sameTextSelection, validateDocument, validateSectionRanges } from "./blogDocument.js";

// JSON object property order and section array order are not contract semantics.
export function confirmBlogSave(result, body, sections, expectedRevision) {
  validateDocument(result.document);
  validateSectionRanges(result.document, result.sections);
  const fields = (doc) => doc.blocks.map((block) => [
    block.id, block.kind,
    block.runs.map((run) => [run.text, [...run.marks].sort()]),
  ]);
  if (result.status !== "draft" || result.revision <= expectedRevision ||
      result.title !== body.title || result.description !== body.description ||
      (result.category || null) !== body.category ||
      JSON.stringify(fields(result.document)) !== JSON.stringify(fields(body.document)) ||
      result.sections.length !== body.text_section_ranges.length)
    throw new Error("The saved draft differs from the submitted document.");
  for (const entry of body.text_section_ranges) {
    const matches = result.sections.filter((section) => section.id === entry.section_id);
    const original = sections.find((section) => section.id === entry.section_id);
    if (matches.length !== 1 || !original || matches[0].price_minor !== original.price_minor ||
        !sameTextSelection(matches[0].selection, { kind: "text", range: entry.range }))
      throw new Error("The saved premium sections differ from the submitted ranges.");
  }
}
