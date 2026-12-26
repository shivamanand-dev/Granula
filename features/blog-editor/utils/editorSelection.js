import {
  $getSelection,
  COMMAND_PRIORITY_LOW,
  SELECTION_CHANGE_COMMAND,
} from "lexical";
import { $serializeBlogDocument } from "./lexicalDocument.js";
import { $captureSelectionIntent } from "./selectionRange.js";

export function registerBlogSelectionListener(
  editor,
  {
    blockIds,
    getSections,
    getRevision,
    getAdjustmentId = () => null,
    unavailableReason,
    onIntent,
    onStatus,
  },
) {
  return editor.registerCommand(
    SELECTION_CHANGE_COMMAND,
    () => {
      const selection = $getSelection();
      if (!selection) return false;
      const reason = unavailableReason();
      if (reason) {
        onIntent(null);
        onStatus(reason);
        return false;
      }
      try {
        const sections = getSections();
        const document = $serializeBlogDocument(
          blockIds(),
          undefined,
          new Set(sections.map((section) => section.id)),
        );
        onIntent(
          $captureSelectionIntent(
            selection,
            document,
            blockIds(),
            sections.filter((section) => section.id !== getAdjustmentId()),
            getRevision(),
          ),
        );
        onStatus(
          getAdjustmentId()
            ? "Replacement ready. Choose Review selection."
            : "Selection ready. Choose Monetize selection to set a price.",
        );
      } catch (problem) {
        onIntent(null);
        onStatus(
          problem.message || "Select text to prepare a premium section.",
        );
      }
      return false;
    },
    COMMAND_PRIORITY_LOW,
  );
}
