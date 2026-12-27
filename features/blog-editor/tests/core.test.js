import test from "node:test";
import assert from "node:assert/strict";
import { createHeadlessEditor } from "@lexical/headless";
import {
  $createParagraphNode,
  $createRangeSelection,
  $createTextNode,
  $getRoot,
  $getSelection,
  $setSelection,
} from "lexical";
import { MarkNode } from "@lexical/mark";
import {
  $indexMonetization,
  $monetizeSelection,
  $removeMonetization,
} from "../utils/annotations.js";
import { parsePricePaise } from "../utils/price.js";

function editor() {
  return createHeadlessEditor({
    namespace: "test",
    nodes: [MarkNode],
    onError(error) {
      throw error;
    },
  });
}
function documentWithParagraphs(instance, paragraphs) {
  const keys = [];
  instance.update(
    () => {
      const root = $getRoot();
      root.clear();
      for (const text of paragraphs) {
        const node = $createTextNode(text);
        keys.push(node.getKey());
        root.append($createParagraphNode().append(node));
      }
    },
    { discrete: true },
  );
  return keys;
}
function select(
  instance,
  anchorKey,
  anchorOffset,
  focusKey,
  focusOffset,
  action,
) {
  instance.update(
    () => {
      const selection = $createRangeSelection();
      selection.anchor.set(anchorKey, anchorOffset, "text");
      selection.focus.set(focusKey, focusOffset, "text");
      $setSelection(selection);
      action();
    },
    { discrete: true },
  );
}
test("cross-paragraph selection uses one section id and preserves text", () => {
  const instance = editor();
  const [a, b] = documentWithParagraphs(instance, [
    "First paragraph",
    "Second paragraph",
  ]);
  select(instance, a, 6, b, 6, () => $monetizeSelection("section-1"));
  instance.getEditorState().read(() => {
    assert.equal(
      $getRoot().getTextContent(),
      "First paragraph\n\nSecond paragraph",
    );
    const index = $indexMonetization();
    assert.equal(index.size, 1);
    assert.deepEqual(index.get("section-1"), ["paragraph", "Second"]);
  });
  instance.update(() => $removeMonetization("section-1"), { discrete: true });
  instance.getEditorState().read(() => {
    assert.equal($indexMonetization().size, 0);
    assert.equal(
      $getRoot().getTextContent(),
      "First paragraph\n\nSecond paragraph",
    );
  });
});
test("prices are parsed exactly and invalid amounts are rejected", () => {
  assert.equal(parsePricePaise("9.50"), 950);
  assert.equal(parsePricePaise("0.50"), 50);
  for (const input of ["0", "-1", "1.001", "NaN", "Infinity", ""])
    assert.throws(() => parsePricePaise(input));
});

import { createDocumentHistory } from "../utils/history.js";

test("three words and half a sentence are marked without altering text", () => {
  const instance = editor();
  const [key] = documentWithParagraphs(instance, ["One two three four five."]);
  select(instance, key, 0, key, 13, () => $monetizeSelection("words"));
  instance.getEditorState().read(() => {
    assert.deepEqual($indexMonetization().get("words"), ["One two three"]);
    assert.equal($getRoot().getTextContent(), "One two three four five.");
  });
});

test("whole paragraphs and formatted cross-paragraph selections retain formatting", () => {
  const instance = editor();
  let a, b;
  instance.update(
    () => {
      const root = $getRoot();
      root.clear();
      const first = $createTextNode("Bold words").toggleFormat("bold");
      const second = $createTextNode("Italic words").toggleFormat("italic");
      a = first.getKey();
      b = second.getKey();
      root.append(
        $createParagraphNode().append(first),
        $createParagraphNode().append(second),
      );
    },
    { discrete: true },
  );
  select(instance, a, 0, b, 12, () => $monetizeSelection("formatted"));
  instance.getEditorState().read(() => {
    assert.deepEqual($indexMonetization().get("formatted"), [
      "Bold words",
      "Italic words",
    ]);
    const children = $getRoot().getChildren();
    assert.ok(children[0].getAllTextNodes()[0].hasFormat("bold"));
    assert.ok(children[1].getAllTextNodes()[0].hasFormat("italic"));
  });
  instance.update(() => $removeMonetization("formatted"), { discrete: true });
  instance.getEditorState().read(() => {
    const children = $getRoot().getChildren();
    assert.ok(children[0].getAllTextNodes()[0].hasFormat("bold"));
    assert.ok(children[1].getAllTextNodes()[0].hasFormat("italic"));
  });
});

test("document and metadata snapshots undo and redo together", () => {
  const instance = editor();
  const [key] = documentWithParagraphs(instance, ["one two three"]);
  const history = createDocumentHistory(instance);
  select(instance, key, 0, key, 3, () => $monetizeSelection("paid"));
  history.record([{ id: "paid", pricePaise: 500 }]);
  history.record([{ id: "paid", pricePaise: 900 }]);
  assert.equal(history.undo()[0].pricePaise, 500);
  assert.deepEqual(history.undo(), []);
  instance
    .getEditorState()
    .read(() => assert.equal($indexMonetization().size, 0));
  assert.equal(history.redo()[0].id, "paid");
  instance
    .getEditorState()
    .read(() => assert.equal($indexMonetization().size, 1));
  assert.equal(history.redo()[0].pricePaise, 900);
});

test("marked document survives serialization and restoration", () => {
  const instance = editor();
  const [a, b] = documentWithParagraphs(instance, [
    "Creative ideas",
    "have value",
  ]);
  select(instance, a, 9, b, 4, () => $monetizeSelection("persisted"));
  const serialized = JSON.stringify(instance.getEditorState().toJSON());
  const restored = editor();
  restored.setEditorState(restored.parseEditorState(serialized));
  restored
    .getEditorState()
    .read(() =>
      assert.deepEqual($indexMonetization().get("persisted"), [
        "ideas",
        "have",
      ]),
    );
});

test("reject overlapping selections and allow adjacent selections", () => {
  const instance = editor();
  const [key] = documentWithParagraphs(instance, ["alpha beta gamma"]);
  select(instance, key, 0, key, 5, () => $monetizeSelection("first"));
  let marked, free;
  instance.getEditorState().read(() => {
    const nodes = $getRoot().getFirstChild().getAllTextNodes();
    marked = nodes[0].getKey();
    free = nodes[1].getKey();
  });
  assert.throws(
    () =>
      select(instance, marked, 1, free, 4, () => $monetizeSelection("overlap")),
    /overlaps/,
  );
  select(instance, free, 0, free, 5, () => $monetizeSelection("adjacent"));
  instance.getEditorState().read(() => {
    const index = $indexMonetization();
    assert.deepEqual(index.get("first"), ["alpha"]);
    assert.deepEqual(index.get("adjacent"), [" beta"]);
  });
});

import { reconcileSections, editSection } from "../utils/sections.js";

test("editing prices preserves the section ID and validates values", () => {
  const original = [{ id: "one", pricePaise: 500, currency: "INR" }];
  const changed = editSection(original, "one", {
    id: "ignored",
    pricePaise: 950,
  });
  assert.equal(changed[0].id, "one");
  assert.equal(changed[0].pricePaise, 950);
  assert.equal(original[0].pricePaise, 500);
  assert.throws(() => editSection(original, "one", { pricePaise: 0 }));
});
test("reconciliation detects missing, duplicate and orphaned metadata", () => {
  const index = new Map([
    ["present", ["Words"]],
    ["missing", ["More"]],
  ]);
  const result = reconcileSections(index, [
    { id: "present", pricePaise: 500, currency: "INR" },
    { id: "present", pricePaise: 500, currency: "INR" },
    { id: "orphan", pricePaise: 900, currency: "INR" },
  ]);
  assert.deepEqual(
    result.sections.map((item) => item.id),
    ["present"],
  );
  assert.equal(result.errors.length, 2);
});

test("independent selections retain distinct identifiers and text", () => {
  const instance = editor();
  const [a, b] = documentWithParagraphs(instance, [
    "A short first sentence.",
    "A second paragraph.",
  ]);
  select(instance, a, 2, a, 13, () => $monetizeSelection("one"));
  select(instance, b, 2, b, 8, () => $monetizeSelection("two"));
  instance.getEditorState().read(() => {
    const index = $indexMonetization();
    assert.deepEqual(index.get("one"), ["short first"]);
    assert.deepEqual(index.get("two"), ["second"]);
  });
});

test("partial deletion keeps a mark and full deletion produces an orphan", () => {
  const instance = editor();
  const [key] = documentWithParagraphs(instance, ["Premium passage"]);
  select(instance, key, 0, key, 15, () => $monetizeSelection("paid"));
  instance.update(
    () => {
      const node = $getRoot().getFirstChild().getAllTextNodes()[0];
      node.setTextContent("Premium");
    },
    { discrete: true },
  );
  instance
    .getEditorState()
    .read(() =>
      assert.deepEqual($indexMonetization().get("paid"), ["Premium"]),
    );
  instance.update(
    () => {
      $getRoot().clear();
      $getRoot().append($createParagraphNode());
    },
    { discrete: true },
  );
  instance.getEditorState().read(() => {
    const result = reconcileSections($indexMonetization(), [
      { id: "paid", currency: "INR", pricePaise: 500 },
    ]);
    assert.equal(result.sections.length, 0);
  });
});

test("Unicode cross-paragraph annotations survive serialization", () => {
  const instance = editor();
  const [a, b] = documentWithParagraphs(instance, [
    "Hello 🌿 creator",
    "नमस्ते दुनिया",
  ]);
  select(instance, a, 6, b, 6, () => $monetizeSelection("unicode"));
  const json = JSON.stringify(instance.getEditorState().toJSON());
  const restored = editor();
  restored.setEditorState(restored.parseEditorState(json));
  restored.getEditorState().read(() => {
    const fragments = $indexMonetization().get("unicode");
    assert.ok(fragments[0].includes("🌿"));
    assert.ok(fragments[1].includes("नमस्ते"));
  });
});

test("text inserted inside a premium section keeps its annotation", () => {
  const instance = editor();
  const [key] = documentWithParagraphs(instance, ["alpha beta gamma"]);
  select(instance, key, 6, key, 10, () => $monetizeSelection("paid"));
  let premiumKey;
  instance.getEditorState().read(() => {
    premiumKey = $getRoot().getFirstChild().getAllTextNodes()[1].getKey();
  });
  select(instance, premiumKey, 2, premiumKey, 2, () => {
    $getSelection().insertText("X");
  });
  instance.getEditorState().read(() => {
    assert.deepEqual($indexMonetization().get("paid"), ["beXta"]);
    assert.equal($getRoot().getTextContent(), "alpha beXta gamma");
  });
});

test("text inserted in free content remains outside a premium section", () => {
  const instance = editor();
  const [key] = documentWithParagraphs(instance, ["alpha beta gamma"]);
  select(instance, key, 6, key, 10, () => $monetizeSelection("paid"));
  let freeKey;
  instance.getEditorState().read(() => {
    freeKey = $getRoot().getFirstChild().getAllTextNodes()[0].getKey();
  });
  select(instance, freeKey, 2, freeKey, 2, () => {
    $getSelection().insertText("X");
  });
  instance.getEditorState().read(() => {
    assert.deepEqual($indexMonetization().get("paid"), ["beta"]);
    assert.equal($getRoot().getTextContent(), "alXpha beta gamma");
  });
});

test("splitting a premium paragraph preserves its section identity", () => {
  const instance = editor();
  const [key] = documentWithParagraphs(instance, ["alpha beta gamma"]);
  select(instance, key, 6, key, 10, () => $monetizeSelection("paid"));
  let premiumKey;
  instance.getEditorState().read(() => {
    premiumKey = $getRoot().getFirstChild().getAllTextNodes()[1].getKey();
  });
  select(instance, premiumKey, 2, premiumKey, 2, () => {
    $getSelection().insertParagraph();
  });
  instance.getEditorState().read(() => {
    assert.equal($indexMonetization().get("paid").join(""), "beta");
    assert.equal($getRoot().getChildrenSize(), 2);
  });
});

test("formatting selected premium text preserves its annotation", () => {
  const instance = editor();
  const [key] = documentWithParagraphs(instance, ["alpha beta gamma"]);
  select(instance, key, 6, key, 10, () => $monetizeSelection("paid"));
  let premiumKey;
  instance.getEditorState().read(() => {
    premiumKey = $getRoot().getFirstChild().getAllTextNodes()[1].getKey();
  });
  select(instance, premiumKey, 0, premiumKey, 4, () => {
    $getSelection().formatText("bold");
  });
  instance.getEditorState().read(() => {
    assert.deepEqual($indexMonetization().get("paid"), ["beta"]);
    assert.ok(
      $getRoot().getFirstChild().getAllTextNodes()[1].hasFormat("bold"),
    );
  });
});

test("AI passage location selects formatted cross-paragraph UTF-16 ranges without editing text", async () => {
  const { $selectTextRange, $selectionToTextRange } = await import("../utils/selectionRange.js");
  const { $serializeBlogDocument } = await import("../utils/lexicalDocument.js");
  const instance = editor();
  documentWithParagraphs(instance, ["First bold words", "Second three words"]);
  const ids = new Map(); const blockIds = ["00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"];
  instance.update(() => { const blocks = $getRoot().getChildren(); blocks[0].getFirstChild().toggleFormat("bold"); blocks.forEach((block, index) => ids.set(block.getKey(), blockIds[index])); }, { discrete: true });
  const document = instance.getEditorState().read(() => $serializeBlogDocument(ids));
  const range = { start: { block_id: blockIds[0], offset_utf16: 6 }, end: { block_id: blockIds[1], offset_utf16: 12 } };
  instance.update(() => { const selection = $selectTextRange(document, range, ids); assert.deepEqual($selectionToTextRange(selection, document, ids), range); }, { discrete: true });
  assert.deepEqual(instance.getEditorState().read(() => $serializeBlogDocument(ids)), document);
  assert.throws(() => instance.update(() => $selectTextRange(document, range, ids, [{ selection: { kind: "text", range } }]), { discrete: true }));
});

test("suggested selections become confirmed marks sequentially while preserving remaining text", async () => {
  const { $selectTextRange, $captureSelectionIntent } = await import("../utils/selectionRange.js");
  const { $serializeBlogDocument } = await import("../utils/lexicalDocument.js");
  const { applyConfirmedSectionHighlight } = await import("../utils/confirmedSection.js");
  const instance = editor(); documentWithParagraphs(instance, ["one two three four five six seven eight"]);
  const ids = new Map(), block = "00000000-0000-4000-8000-000000000001";
  instance.getEditorState().read(() => ids.set($getRoot().getFirstChild().getKey(), block));
  const document = instance.getEditorState().read(() => $serializeBlogDocument(ids));
  const ranges = [[0, 13], [14, 27]].map(([start, end]) => ({ start: { block_id: block, offset_utf16: start }, end: { block_id: block, offset_utf16: end } }));
  let sections = [];
  for (let index = 0; index < ranges.length; index++) {
    let intent;
    instance.update(() => { const selection = $selectTextRange(document, ranges[index], ids, sections); intent = $captureSelectionIntent(selection, document, ids, sections, index); }, { discrete: true });
    const section = { id: `00000000-0000-4000-8000-00000000000${index + 2}`, selection: { kind: "text", range: ranges[index] }, price_minor: 500, currency: "INR" };
    sections = applyConfirmedSectionHighlight(instance, { section, intent, document, sections, blockIds: ids });
  }
  const { sameBlogContent } = await import("../utils/blogDocument.js");
  instance.getEditorState().read(() => { assert.equal($indexMonetization().size, 2); assert.equal(sameBlogContent($serializeBlogDocument(ids, undefined, new Set(sections.map((s) => s.id))), document), true); });
});

test("AI visual range maps UTF-16 offsets across DOM text nodes without editor updates", async () => {
  const { recommendationDomRange, textOffsetPoint } = await import("../utils/recommendationHighlight.js");
  const first = { data: "Hello " }, second = { data: "😀 bold" }, third = { data: "more words" };
  assert.deepEqual(textOffsetPoint([first, second], 6, true), { node: second, offset: 0 });
  assert.deepEqual(textOffsetPoint([first, second], 6, false), { node: first, offset: 6 });
  const ids = ["00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"];
  const model = { blocks: [{ id: ids[0], kind: "paragraph", runs: [{ text: "Hello 😀 bold", marks: ["bold"] }] }, { id: ids[1], kind: "paragraph", runs: [{ text: "more words", marks: [] }] }] };
  const elements = { a: [first, second], b: [third] };
  const doc = { createTreeWalker(element) { let index = -1; return { currentNode: null, nextNode() { index++; this.currentNode = element[index]; return index < element.length; } }; }, createRange() { return { setStart(node, offset) { this.start = [node, offset]; }, setEnd(node, offset) { this.end = [node, offset]; } }; } };
  const editor = { getRootElement: () => ({ ownerDocument: doc }), getElementByKey: (key) => elements[key] };
  const result = recommendationDomRange(editor, new Map([["a", ids[0]], ["b", ids[1]]]), model, { start: { block_id: ids[0], offset_utf16: 6 }, end: { block_id: ids[1], offset_utf16: 4 } });
  assert.deepEqual(result.start, [second, 0]); assert.deepEqual(result.end, [third, 4]);
  assert.throws(() => recommendationDomRange(editor, new Map([["a", ids[0]], ["b", ids[1]]]), model, { start: { block_id: ids[0], offset_utf16: 7 }, end: { block_id: ids[1], offset_utf16: 4 } }));
});
