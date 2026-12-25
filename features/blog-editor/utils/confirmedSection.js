import { $getNodeByKey, $getSelection, $setSelection } from "lexical";
import { $monetizeSelection } from "./annotations.js";
import {
  sameTextSelection,
  validateSectionRanges,
  validateTextRange,
} from "./blogDocument.js";
import { $serializeBlogDocument } from "./lexicalDocument.js";
import { $selectionToTextRange } from "./selectionRange.js";

export function applyConfirmedSectionHighlight(
  editor,
  { section, intent, document, sections, blockIds },
) {
  if (sections.some((item) => item.id === section.id))
    throw new Error("Duplicate section identity.");
  const next = [...sections, section];
  validateSectionRanges(document, next);
  editor.update(
    () => {
      if (
        !$getNodeByKey(intent.selection.anchor.key) ||
        !$getNodeByKey(intent.selection.focus.key)
      )
        throw new Error("Selection is no longer available.");
      $setSelection(intent.selection.clone());
      const current = $serializeBlogDocument(
        blockIds,
        undefined,
        new Set(sections.map((item) => item.id)),
      );
      const range = $selectionToTextRange(
        $getSelection(),
        current,
        blockIds,
        sections,
      );
      if (
        !sameTextSelection({ kind: "text", range }, section.selection) ||
        validateTextRange(current, range).text !== intent.text
      )
        throw new Error("The selected passage changed.");
      $monetizeSelection(section.id);
      $setSelection(null);
    },
    { discrete: true },
  );
  return next;
}
