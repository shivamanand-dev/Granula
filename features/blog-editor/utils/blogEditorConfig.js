import { MarkNode } from "@lexical/mark";
import { $restoreBlogDocument } from "./lexicalDocument.js";

export function $initializeOwnerBlog(owner, blockIds) {
  return $restoreBlogDocument(owner.document, blockIds, owner.sections);
}

export function createBlogEditorConfig() {
  return {
    namespace: "GranulaBlogEditor",
    nodes: [MarkNode],
    theme: {
      paragraph: "blog-paragraph",
      text: {
        bold: "blog-bold",
        italic: "blog-italic",
        underline: "blog-underline",
        strikethrough: "blog-strike",
      },
      mark: "blog-mark",
    },
    onError(error) {
      throw error;
    },
  };
}
