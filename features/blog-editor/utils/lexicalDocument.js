import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isParagraphNode,
  $isTextNode,
} from "lexical";
import { $isMarkNode } from "@lexical/mark";
import { validateDocument } from "./blogDocument.js";

const FORMATS = ["bold", "italic", "underline", "code"];

/** Operates inside an editor-state read; IDs follow Lexical block identities. */
export function $serializeBlogDocument(
  blockIds,
  createId = () => crypto.randomUUID(),
) {
  const blocks = $getRoot()
    .getChildren()
    .map((block) => {
      if (!$isParagraphNode(block))
        throw new Error("This editor cannot safely save this block type yet.");
      if (block.getFormatType() || block.getIndent())
        throw new Error(
          "Remove unsupported paragraph formatting before saving.",
        );
      let id = blockIds.get(block.getKey());
      if (!id) {
        id = createId();
        blockIds.set(block.getKey(), id);
      }
      const runs = [];
      function visit(node) {
        if ($isMarkNode(node))
          throw new Error(
            "Local monetized selections cannot be uploaded as server sections. Remove them before creating a draft.",
          );
        if ($isTextNode(node)) {
          if (
            node.getStyle() ||
            node.getMode() !== "normal" ||
            node.hasFormat("strikethrough") ||
            node.hasFormat("subscript") ||
            node.hasFormat("superscript") ||
            node.hasFormat("highlight") ||
            node.hasFormat("lowercase") ||
            node.hasFormat("uppercase") ||
            node.hasFormat("capitalize")
          )
            throw new Error("Remove unsupported formatting before saving.");
          const text = node.getTextContent();
          if (text)
            runs.push({
              text,
              marks: FORMATS.filter((format) => node.hasFormat(format)),
            });
        } else throw new Error("Remove unsupported content before saving.");
      }
      block.getChildren().forEach(visit);
      return { id, kind: "paragraph", runs };
    });
  return validateDocument({ blocks });
}

/** Called only for supported, section-free server drafts inside editor.update. */
export function $restoreBlogDocument(document, blockIds) {
  validateDocument(document);
  if (document.blocks.some((block) => block.kind !== "paragraph"))
    throw new Error(
      "This draft contains block types this editor cannot safely restore yet.",
    );
  const root = $getRoot();
  root.clear();
  for (const block of document.blocks) {
    const paragraph = $createParagraphNode();
    blockIds.set(paragraph.getKey(), block.id);
    for (const run of block.runs) {
      const node = $createTextNode(run.text);
      for (const mark of run.marks) node.toggleFormat(mark);
      paragraph.append(node);
    }
    root.append(paragraph);
  }
  if (!document.blocks.length) root.append($createParagraphNode());
}
