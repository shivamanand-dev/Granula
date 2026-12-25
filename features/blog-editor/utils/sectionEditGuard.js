import { validateSectionRanges, validateTextRange } from "./blogDocument.js";

// Without range remapping, preserve all text that determines a saved endpoint.
// Changes after a section and in unrelated blocks remain editable.
export function assertSafeSectionEdits(before, after, sections, marks) {
  if (!sections.length) return;
  validateSectionRanges(before, sections);
  try {
    validateSectionRanges(after, sections);
  } catch {
    throw new Error(
      "This edit changes a saved premium selection. Undo it before saving; range adjustments are not available yet.",
    );
  }
  const text = (block) => block.runs.map((run) => run.text).join("");
  for (const section of sections) {
    const oldRange = validateTextRange(before, section.selection.range);
    const newRange = validateTextRange(after, section.selection.range);
    const oldBlocks = before.blocks.slice(oldRange.start, oldRange.end + 1);
    const newBlocks = after.blocks.slice(newRange.start, newRange.end + 1);
    if (
      oldBlocks.length !== newBlocks.length ||
      oldBlocks.some((block, index) => block.id !== newBlocks[index].id)
    )
      throw new Error(
        "This edit changes a saved premium selection. Undo the edit before saving; range adjustments are not available yet.",
      );
    for (let index = 0; index < oldBlocks.length; index++) {
      const limit =
        index === oldBlocks.length - 1
          ? section.selection.range.end.offset_utf16
          : undefined;
      if (
        text(oldBlocks[index]).slice(0, limit) !==
        text(newBlocks[index]).slice(0, limit)
      )
        throw new Error(
          "This edit changes text before or inside a saved premium selection. Undo it before saving; range adjustments are not available yet.",
        );
    }
    if ((marks.get(section.id) || []).join("\n") !== newRange.text)
      throw new Error(
        "A saved premium highlight changed. Undo the edit before saving.",
      );
  }
}
