import {
  $getSelection,
  $isDecoratorNode,
  $isRangeSelection,
  $isTextNode,
  $nodesOfType,
} from "lexical";
import {
  $isMarkNode,
  $unwrapMarkNode,
  $wrapSelectionInMarkNode,
  MarkNode,
} from "@lexical/mark";

function selectedTextNodes(selection) {
  const [start, end] = selection.isBackward()
    ? [selection.focus, selection.anchor]
    : [selection.anchor, selection.focus];
  return selection.getNodes().filter((node) => {
    if (!$isTextNode(node)) return false;
    const length = node.getTextContentSize();
    const from =
      start.key === node.getKey() && start.type === "text" ? start.offset : 0;
    const to =
      end.key === node.getKey() && end.type === "text" ? end.offset : length;
    return to > from;
  });
}

/** Validate and annotate the current Lexical range. Call inside editor.update. */
export function $monetizeSelection(id) {
  const selection = $getSelection();
  if (
    !$isRangeSelection(selection) ||
    selection.isCollapsed() ||
    !selection.getTextContent().trim()
  )
    throw new Error("Select text to monetize.");
  if (!id || typeof id !== "string")
    throw new Error("Invalid section identifier.");
  if ($nodesOfType(MarkNode).some((node) => node.getIDs().includes(id)))
    throw new Error("Section identifier already exists.");
  if (selection.getNodes().some($isDecoratorNode))
    throw new Error("Select text without embedded content.");
  const nodes = selectedTextNodes(selection);
  if (!nodes.length) throw new Error("Select text to monetize.");
  for (const node of nodes) {
    let parent = node.getParent();
    while (parent) {
      if ($isMarkNode(parent))
        throw new Error(
          "This selection overlaps an existing monetized section.",
        );
      parent = parent.getParent();
    }
  }
  $wrapSelectionInMarkNode(selection, selection.isBackward(), id);
}

/** Remove only the annotation, preserving all document text and formatting. */
export function $removeMonetization(id) {
  for (const mark of $nodesOfType(MarkNode)) {
    if (mark.getIDs().includes(id)) {
      if (mark.getIDs().length === 1) $unwrapMarkNode(mark);
      else mark.deleteID(id);
    }
  }
}

/** Index marked fragments from the current document. */
export function $indexMonetization() {
  const index = new Map();
  for (const mark of $nodesOfType(MarkNode)) {
    for (const id of mark.getIDs()) {
      index.set(id, [...(index.get(id) || []), mark.getTextContent()]);
    }
  }
  return index;
}
