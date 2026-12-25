import { $getRoot, $isElementNode, $isRangeSelection } from "lexical";
import { rangesOverlap, validateTextRange } from "./blogDocument.js";

// Lexical text offsets and the contract both count UTF-16 code units.
function pointPosition(point, blockIds) {
  const root = $getRoot();
  let node = point.getNode();
  if (node.is(root)) {
    const blocks = root.getChildren();
    if (!blocks.length || point.offset < 0 || point.offset > blocks.length)
      throw new Error("Select text within the article.");
    if (point.offset === blocks.length) {
      const block = blocks[blocks.length - 1];
      return {
        block_id: blockIds.get(block.getKey()),
        offset_utf16: block.getTextContentSize(),
      };
    }
    return {
      block_id: blockIds.get(blocks[point.offset].getKey()),
      offset_utf16: 0,
    };
  }
  let offset;
  if (point.type === "text") {
    if (point.offset < 0 || point.offset > node.getTextContentSize())
      throw new Error("The selection is no longer valid.");
    offset = point.offset;
  } else {
    if (
      !$isElementNode(node) ||
      point.offset < 0 ||
      point.offset > node.getChildrenSize()
    )
      throw new Error("The selection is no longer valid.");
    offset = node
      .getChildren()
      .slice(0, point.offset)
      .reduce((sum, child) => sum + child.getTextContentSize(), 0);
  }
  while (node.getParent() && !node.getParent().is(root)) {
    let sibling = node.getPreviousSibling();
    while (sibling) {
      offset += sibling.getTextContentSize();
      sibling = sibling.getPreviousSibling();
    }
    node = node.getParent();
  }
  if (!node.getParent()?.is(root) || !blockIds.has(node.getKey()))
    throw new Error("The selected paragraph must be saved first.");
  return { block_id: blockIds.get(node.getKey()), offset_utf16: offset };
}

export function $selectionToTextRange(
  selection,
  document,
  blockIds,
  sections = [],
) {
  if (!$isRangeSelection(selection) || selection.isCollapsed())
    throw new Error("Select text to monetize.");
  const [first, last] = selection.isBackward()
    ? [selection.focus, selection.anchor]
    : [selection.anchor, selection.focus];
  const start = pointPosition(first, blockIds);
  const end = pointPosition(last, blockIds);
  const blocks = document.blocks;
  let startIndex = blocks.findIndex((block) => block.id === start.block_id);
  let endIndex = blocks.findIndex((block) => block.id === end.block_id);
  const length = (block) =>
    block.runs.reduce((sum, run) => sum + run.text.length, 0);
  while (
    startIndex >= 0 &&
    startIndex < endIndex &&
    start.offset_utf16 === length(blocks[startIndex])
  ) {
    startIndex += 1;
    start.block_id = blocks[startIndex].id;
    start.offset_utf16 = 0;
  }
  while (endIndex > startIndex && end.offset_utf16 === 0) {
    endIndex -= 1;
    end.block_id = blocks[endIndex].id;
    end.offset_utf16 = length(blocks[endIndex]);
  }
  const range = { start, end };
  validateTextRange(document, range, { minimumWords: 3 });
  if (
    sections.some((section) =>
      rangesOverlap(document, range, section.selection.range),
    )
  )
    throw new Error("This selection overlaps an existing premium section.");
  return range;
}

// Capture the selection while the editor owns focus; a toolbar can retain this
// intent without relying on the browser's later, potentially collapsed range.
export function $captureSelectionIntent(
  selection,
  document,
  blockIds,
  sections,
  revision,
) {
  const range = $selectionToTextRange(selection, document, blockIds, sections);
  return {
    range,
    text: validateTextRange(document, range).text,
    selection: selection.clone(),
    revision,
  };
}
