import {
  $createTextNode,
  $getSelection,
  $isRangeSelection,
  $isTextNode,
  $nodesOfType,
  BEFORE_INPUT_COMMAND,
  CONTROLLED_TEXT_INSERTION_COMMAND,
  COMMAND_PRIORITY_HIGH,
} from "lexical";
import { $isMarkNode, MarkNode } from "@lexical/mark";

// At an entire section's edge, inserted text belongs to neither neighbor.
function insertFreeAtBoundary(text) {
  const selection = $getSelection();
  if (
    !$isRangeSelection(selection) ||
    !selection.isCollapsed() ||
    selection.anchor.type !== "text" ||
    !text ||
    /[\r\n]/.test(text)
  )
    return false;
  const node = selection.anchor.getNode();
  if (!$isTextNode(node)) return false;
  let mark = node.getParent();
  while (mark && !$isMarkNode(mark)) mark = mark.getParent();
  if (!mark || mark.getIDs().length !== 1) return false;
  const matching = $nodesOfType(MarkNode).filter((item) =>
    item.getIDs().includes(mark.getIDs()[0]),
  );
  const children = mark.getAllTextNodes();
  const atStart =
    matching[0]?.is(mark) &&
    children[0]?.is(node) &&
    selection.anchor.offset === 0;
  const atEnd =
    matching.at(-1)?.is(mark) &&
    children.at(-1)?.is(node) &&
    selection.anchor.offset === node.getTextContentSize();
  if (!atStart && !atEnd) return false;
  const inserted = $createTextNode(text)
    .setFormat(selection.format)
    .setStyle(selection.style);
  if (atStart) mark.insertBefore(inserted);
  else mark.insertAfter(inserted);
  inserted.selectEnd();
  return true;
}

export function registerPremiumBoundaryInsertion(editor) {
  const before = editor.registerCommand(
    BEFORE_INPUT_COMMAND,
    (event) => {
      if (
        event.inputType !== "insertText" ||
        event.isComposing ||
        typeof event.data !== "string"
      )
        return false;
      if (!insertFreeAtBoundary(event.data)) return false;
      event.preventDefault();
      return true;
    },
    COMMAND_PRIORITY_HIGH,
  );
  const controlled = editor.registerCommand(
    CONTROLLED_TEXT_INSERTION_COMMAND,
    (value) => {
      if (typeof value !== "string") return false;
      return insertFreeAtBoundary(value);
    },
    COMMAND_PRIORITY_HIGH,
  );
  return () => {
    before();
    controlled();
  };
}
