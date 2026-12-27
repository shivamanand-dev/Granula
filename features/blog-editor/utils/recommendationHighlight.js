import { validateTextRange } from "./blogDocument.js";

// End boundaries prefer the preceding text node; starts prefer the next node.
export function textOffsetPoint(nodes, offset, isStart) {
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error("Invalid text offset.");
  let remaining = offset;
  for (const node of nodes) {
    const length = node.data.length;
    if (remaining < length || (!isStart && remaining === length)) return { node, offset: remaining };
    remaining -= length;
  }
  throw new Error("Text boundary is unavailable.");
}

export function recommendationDomRange(editor, blockIds, documentModel, selection) {
  validateTextRange(documentModel, selection);
  const document = editor.getRootElement()?.ownerDocument;
  if (!document) throw new Error("Editor is not mounted.");
  function point(boundary, isStart) {
    const block = documentModel.blocks.find((item) => item.id === boundary.block_id);
    const key = [...blockIds].find(([, id]) => id === boundary.block_id)?.[0];
    const element = key && editor.getElementByKey(key);
    if (!element || !block) throw new Error("Saved paragraph is unavailable.");
    const walker = document.createTreeWalker(element, 4);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    if (nodes.map((node) => node.data).join("") !== block.runs.map((run) => run.text).join("")) throw new Error("Editor content no longer matches the saved article.");
    return textOffsetPoint(nodes, boundary.offset_utf16, isStart);
  }
  const start = point(selection.start, true);
  const end = point(selection.end, false);
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range;
}
