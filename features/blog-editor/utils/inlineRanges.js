import { $getRoot, $isTextNode } from "lexical";
import { $isMarkNode } from "@lexical/mark";
import { validateSectionRanges, validateTextRange } from "./blogDocument.js";
import { $indexMonetization } from "./annotations.js";

// Derive ranges from actual Lexical marks, rejecting structural edits and
// fragmented or duplicated section identities instead of guessing intent.
export function $inlineSectionRanges(before, document, sections, blockIds) {
  if (!sections.length) return [];
  if (
    before.blocks.length !== document.blocks.length ||
    before.blocks.some(
      (block, i) =>
        block.id !== document.blocks[i].id ||
        block.kind !== document.blocks[i].kind,
    )
  )
    throw new Error(
      "Paragraph changes involving premium sections are not supported yet. Undo the structural edit before saving.",
    );
  const positions = new Map();
  for (const block of $getRoot().getChildren()) {
    const blockId = blockIds.get(block.getKey());
    let offset = 0;
    function visit(node, ids = []) {
      if ($isMarkNode(node)) {
        const marks = node.getIDs();
        if (marks.length !== 1 || ids.length)
          throw new Error(
            "Premium sections overlap or have invalid highlights.",
          );
        node.getChildren().forEach((child) => visit(child, marks));
      } else if ($isTextNode(node)) {
        const end = offset + node.getTextContentSize();
        for (const id of ids) {
          const previous = positions.get(id);
          if (!previous)
            positions.set(id, {
              start: { block_id: blockId, offset_utf16: offset },
              end: { block_id: blockId, offset_utf16: end },
              blockId,
              endOffset: end,
            });
          else {
            if (previous.blockId === blockId && previous.endOffset !== offset)
              throw new Error(
                "A premium section was split. Undo the edit before saving.",
              );
            previous.end = { block_id: blockId, offset_utf16: end };
            previous.blockId = blockId;
            previous.endOffset = end;
          }
        }
        offset = end;
      } else throw new Error("Unsupported content cannot be saved.");
    }
    block.getChildren().forEach((child) => visit(child));
  }
  if (positions.size !== sections.length)
    throw new Error(
      "A premium passage was removed or duplicated. Undo the edit or remove monetization first.",
    );
  const updated = sections.map((section) => {
    const position = positions.get(section.id);
    if (!position)
      throw new Error(
        "A premium passage was removed. Undo the edit or remove monetization first.",
      );
    return {
      ...section,
      selection: {
        kind: "text",
        range: { start: position.start, end: position.end },
      },
    };
  });
  validateSectionRanges(document, updated);
  const marked = $indexMonetization();
  for (const section of updated) {
    if (
      (marked.get(section.id) || []).join("\n") !==
      validateTextRange(document, section.selection.range).text
    )
      throw new Error(
        "A premium highlight is fragmented. Undo the edit before saving.",
      );
  }
  return updated;
}
