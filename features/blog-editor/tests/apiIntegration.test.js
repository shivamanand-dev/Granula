import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHeadlessEditor } from "@lexical/headless";
import {
  $createParagraphNode,
  $createTextNode,
  $createRangeSelection,
  $getRoot,
  $setSelection,
  SELECTION_CHANGE_COMMAND,
  BEFORE_INPUT_COMMAND,
  CONTROLLED_TEXT_INSERTION_COMMAND,
  COMMAND_PRIORITY_LOW,
  $getSelection,
} from "lexical";
import { MarkNode } from "@lexical/mark";
import {
  $restoreBlogDocument,
  $serializeBlogDocument,
} from "../utils/lexicalDocument.js";
import {
  validateTextRange,
  rangesOverlap,
  validateSectionRanges,
} from "../utils/blogDocument.js";
import {
  createBlog,
  updateBlog,
  getBlogPreview,
  createTextSection,
} from "../services/blog.service.js";
import { applyConfirmedSectionHighlight } from "../utils/confirmedSection.js";
import {
  persistSectionChange,
  sectionChange,
  reconcileSectionHighlights,
} from "../utils/manageSection.js";
import { setCsrfToken } from "../../../lib/api/csrf.js";
import {
  $selectionToTextRange,
  $captureSelectionIntent,
} from "../utils/selectionRange.js";
import { $indexMonetization } from "../utils/annotations.js";
import { $inlineSectionRanges } from "../utils/inlineRanges.js";
import { confirmBlogSave } from "../utils/saveConfirmation.js";
import { registerPremiumBoundaryInsertion } from "../utils/premiumBoundary.js";
import { assertSafeSectionEdits } from "../utils/sectionEditGuard.js";
import { $initializeOwnerBlog } from "../utils/blogEditorConfig.js";
import { registerBlogSelectionListener } from "../utils/editorSelection.js";
import {
  fingerprintBlog,
  readBlogRecovery,
  saveBlogRecovery,
  clearBlogRecovery,
} from "../services/blogRecovery.js";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const openapi = JSON.parse(
  readFileSync(
    new URL("../../../docs/endpoints/Granula_OpenAPI_v1.json", import.meta.url),
  ),
);
const draft =
  openapi.paths["/studio/blogs/"].post.responses["201"].content[
    "application/json"
  ].examples.default.value;
const preview =
  openapi.paths["/studio/contents/{content_id}/preview/"].get.responses["200"]
    .content["application/json"].examples.default.value;
const context = "blog-test-context";

test("save confirmation accepts reordered JSON keys but rejects stale or different content", () => {
  const document = { blocks: [{ id: id(1), kind: "paragraph", runs: [{ text: "hello", marks: ["bold", "italic"] }] }] };
  const body = { title: "Title", description: "", category: null, document, text_section_ranges: [] };
  const response = { status: "draft", revision: 2, title: "Title", description: "", category: null, sections: [], document: { blocks: [{ runs: [{ marks: ["italic", "bold"], text: "hello" }], kind: "paragraph", id: id(1) }] } };
  assert.doesNotThrow(() => confirmBlogSave(response, body, [], 1));
  assert.throws(() => confirmBlogSave({ ...response, revision: 1 }, body, [], 1));
  assert.throws(() => confirmBlogSave({ ...response, title: "Changed" }, body, [], 1));
});

test("management validates exact prices and permits a replacement over its own range only", () => {
  const document = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [{ text: "one two three four five six seven", marks: [] }],
      },
    ],
  };
  const range = (start, end) => ({
    start: { block_id: id(1), offset_utf16: start },
    end: { block_id: id(1), offset_utf16: end },
  });
  const section = {
    id: id(2),
    selection: { kind: "text", range: range(0, 13) },
  };
  const other = {
    id: id(3),
    selection: { kind: "text", range: range(19, 33) },
  };
  const sections = [section, other];
  const adjust = {
    mode: "adjust",
    range: range(4, 18),
    text: "two three four",
  };
  assert.deepEqual(sectionChange(adjust, section, document, sections, false), {
    selection: { kind: "text", range: adjust.range },
  });
  assert.throws(
    () =>
      sectionChange(
        { ...adjust, range: range(4, 23), text: "two three four five" },
        section,
        document,
        sections,
        false,
      ),
    /overlaps/,
  );
  const price = (value, frozen = false) =>
    sectionChange(
      { mode: "price", price: value },
      section,
      document,
      sections,
      frozen,
    );
  assert.deepEqual(price("25.99", true), { price_minor: 2599 });
  assert.deepEqual(price(""), { price_minor: null });
  for (const value of ["0", "-2", "5.005", "1e3"])
    assert.throws(() => price(value));
  assert.throws(() => price("", true));
  assert.throws(
    () => sectionChange(adjust, section, document, sections, true),
    /locked/,
  );
  assert.throws(
    () => sectionChange({ mode: "remove" }, section, document, sections, true),
    /locked/,
  );
});

test("management patches price, reconciles stale or interrupted requests, and removes only the confirmed highlight", async () => {
  const original = globalThis.fetch;
  setCsrfToken("csrf");
  const document = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [
          { text: "one two three ", marks: ["bold"] },
          { text: "four five six", marks: ["italic"] },
        ],
      },
    ],
  };
  const make = (n, start, end) => ({
    id: id(n),
    content_id: draft.id,
    currency: "INR",
    price_minor: null,
    selection: {
      kind: "text",
      range: {
        start: { block_id: id(1), offset_utf16: start },
        end: { block_id: id(1), offset_utf16: end },
      },
    },
  });
  let section = make(2, 0, 13);
  const other = make(3, 14, 27);
  const instance = editor();
  const blockIds = new Map();
  instance.update(
    () => $restoreBlogDocument(document, blockIds, [section, other]),
    { discrete: true },
  );
  const reply = (data) =>
    new Response(JSON.stringify(data), {
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Context": context,
        "X-Content-Revision": String(data.revision),
      },
    });
  const options = (expectedRevision) => ({ context, expectedRevision });
  try {
    globalThis.fetch = async (url, request) => {
      assert.ok(url.endsWith(`/sections/${section.id}`));
      assert.equal(request.method, "PATCH");
      assert.equal(request.headers.get("X-Expected-Revision"), "1");
      assert.equal(request.headers.get("X-CSRFToken"), "csrf");
      assert.deepEqual(JSON.parse(request.body), { price_minor: 550 });
      return reply({ revision: 2, section: { ...section, price_minor: 550 } });
    };
    section = (
      await persistSectionChange(
        draft.id,
        section,
        { price_minor: 550 },
        options(1),
      )
    ).section;
    let writes = 0;
    for (const scenario of ["stale", "network"]) {
      globalThis.fetch = async (_url, request) => {
        if (request.method === "GET")
          return reply({
            ...draft,
            revision: 3,
            document,
            sections: [
              scenario === "stale" ? section : { ...section, price_minor: 650 },
              other,
            ],
          });
        writes++;
        if (scenario === "network") throw new Error("connection lost");
        return new Response(
          JSON.stringify({ error: { code: "STALE_REVISION" } }),
          { status: 412 },
        );
      };
      const result = await persistSectionChange(
        draft.id,
        section,
        { price_minor: 650 },
        options(2),
      );
      assert.equal(result.applied, scenario === "network");
      assert.equal(result.latest.revision, 3);
    }
    assert.equal(writes, 2);
    const replacement = {
      kind: "text",
      range: {
        start: { block_id: id(1), offset_utf16: 4 },
        end: { block_id: id(1), offset_utf16: 18 },
      },
    };
    // A second isolated draft fixture tests replacement with the same UUID.
    const adjustmentEditor = editor();
    const adjustmentIds = new Map();
    adjustmentEditor.update(
      () => $restoreBlogDocument(document, adjustmentIds, [section]),
      { discrete: true },
    );
    globalThis.fetch = async (_url, request) => {
      assert.equal(request.method, "PATCH");
      assert.deepEqual(JSON.parse(request.body), { selection: replacement });
      return reply({
        revision: 4,
        section: { ...section, selection: replacement },
      });
    };
    const adjusted = await persistSectionChange(
      draft.id,
      section,
      { selection: replacement },
      options(3),
    );
    assert.equal(adjusted.section.id, section.id);
    assert.equal(adjusted.section.price_minor, 550);
    reconcileSectionHighlights(
      adjustmentEditor,
      "adjust",
      section.id,
      document,
      adjustmentIds,
      [adjusted.section],
    );
    adjustmentEditor.getEditorState().read(() => {
      assert.equal(
        $indexMonetization().get(section.id).join(""),
        "two three four",
      );
    });
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          error: { code: "INVALID_PRICE", message: "Price rejected" },
        }),
        { status: 400 },
      );
    await assert.rejects(
      persistSectionChange(draft.id, section, { price_minor: 999 }, options(3)),
      /Price rejected/,
    );
    globalThis.fetch = async (_url, request) => {
      assert.equal(request.method, "DELETE");
      assert.equal(request.body, undefined);
      assert.equal(request.headers.get("X-Expected-Revision"), "3");
      return reply({ revision: 4 });
    };
    const removed = await persistSectionChange(
      draft.id,
      section,
      null,
      options(3),
    );
    assert.deepEqual(removed, { revision: 4, section: null });
    reconcileSectionHighlights(
      instance,
      "remove",
      section.id,
      document,
      blockIds,
      [other],
    );
    instance.getEditorState().read(() => {
      assert.equal($indexMonetization().has(section.id), false);
      assert.deepEqual($indexMonetization().get(other.id), ["four five six"]);
      const saved = $serializeBlogDocument(
        blockIds,
        undefined,
        new Set([other.id]),
      );
      assert.deepEqual(saved, document);
    });
  } finally {
    globalThis.fetch = original;
    setCsrfToken(null);
  }
});
test("creation recovery keeps only account-scoped identifiers and payload fingerprint", async () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const body = { title: "private text", document: { blocks: [] } };
  const hash = await fingerprintBlog(body);
  assert.notEqual(hash, await fingerprintBlog({ ...body, title: "other" }));
  const record = {
    key: id(1),
    payloadHash: hash,
    createdAt: 42,
    blockIds: [id(2)],
    contentId: null,
  };
  saveBlogRecovery(storage, "account-a", record);
  assert.deepEqual(readBlogRecovery(storage, "account-a"), record);
  assert.equal(readBlogRecovery(storage, "account-b"), null);
  assert.ok(![...values.values()][0].includes("private text"));
  clearBlogRecovery(storage, "account-a");
  assert.equal(readBlogRecovery(storage, "account-a"), null);
});
const editor = () =>
  createHeadlessEditor({
    namespace: "blog-adapter",
    nodes: [MarkNode],
    onError(error) {
      throw error;
    },
  });

test("selection mapping uses block-wide UTF-16 offsets across formatted nodes and paragraphs", () => {
  const instance = editor();
  const ids = new Map();
  const doc = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [
          { text: "A😀 one ", marks: [] },
          { text: "two", marks: ["bold"] },
        ],
      },
      {
        id: id(2),
        kind: "paragraph",
        runs: [{ text: "three four", marks: [] }],
      },
    ],
  };
  instance.update(() => $restoreBlogDocument(doc, ids), { discrete: true });
  instance.getEditorState().read(() => {
    const [first, second] = $getRoot().getChildren();
    const [plain] = first.getChildren();
    const [tail] = second.getChildren();
    const selection = $createRangeSelection();
    selection.anchor.set(tail.getKey(), 5, "text");
    selection.focus.set(plain.getKey(), 1, "text");
    const range = $selectionToTextRange(selection, doc, ids);
    assert.deepEqual(range, {
      start: { block_id: id(1), offset_utf16: 1 },
      end: { block_id: id(2), offset_utf16: 5 },
    });
    assert.throws(
      () =>
        $selectionToTextRange(selection, doc, ids, [{ selection: { range } }]),
      /overlaps/,
    );
    const intent = $captureSelectionIntent(selection, doc, ids, [], 7);
    selection.anchor.set(tail.getKey(), 0, "text");
    assert.deepEqual(intent.range, range);
    assert.equal(intent.selection.anchor.offset, 5);
    assert.equal(intent.revision, 7);
  });
});
test("editor selection listener captures and retains a validated intent across focus loss", () => {
  const instance = editor();
  const ids = new Map();
  const doc = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [{ text: "one two three four", marks: [] }],
      },
    ],
  };
  instance.update(() => $restoreBlogDocument(doc, ids), { discrete: true });
  let intent = null;
  let status = "";
  const unregister = registerBlogSelectionListener(instance, {
    blockIds: () => ids,
    getSections: () => [],
    getRevision: () => 3,
    unavailableReason: () => "",
    onIntent: (value) => {
      intent = value;
    },
    onStatus: (value) => {
      status = value;
    },
  });
  instance.update(
    () => {
      const node = $getRoot().getFirstChild().getFirstChild();
      const selection = $createRangeSelection();
      selection.anchor.set(node.getKey(), 0, "text");
      selection.focus.set(node.getKey(), 13, "text");
      $setSelection(selection);
      instance.dispatchCommand(SELECTION_CHANGE_COMMAND, undefined);
    },
    { discrete: true },
  );
  assert.equal(intent.range.end.offset_utf16, 13);
  assert.match(status, /ready/i);
  instance.update(
    () => {
      $setSelection(null);
      instance.dispatchCommand(SELECTION_CHANGE_COMMAND, undefined);
    },
    { discrete: true },
  );
  assert.equal(intent.range.end.offset_utf16, 13);
  unregister();
});

test("paragraph document round-trip preserves UUIDs, Unicode and supported formatting", () => {
  const doc = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [
          { text: "A😀 café", marks: ["bold", "italic"] },
          { text: " fine", marks: ["underline", "code"] },
        ],
      },
      { id: id(2), kind: "paragraph", runs: [] },
    ],
  };
  const instance = editor();
  const ids = new Map();
  instance.update(() => $restoreBlogDocument(doc, ids), { discrete: true });
  const result = instance
    .getEditorState()
    .read(() => $serializeBlogDocument(ids));
  assert.deepEqual(result, doc);
});
test("restores server section highlights across paragraphs and formatted runs", () => {
  const instance = editor();
  const ids = new Map();
  const doc = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [
          { text: "One two ", marks: [] },
          { text: "three", marks: ["bold"] },
        ],
      },
      {
        id: id(2),
        kind: "paragraph",
        runs: [{ text: "four five", marks: [] }],
      },
    ],
  };
  const section = {
    id: id(3),
    selection: {
      kind: "text",
      range: {
        start: { block_id: id(1), offset_utf16: 4 },
        end: { block_id: id(2), offset_utf16: 4 },
      },
    },
  };
  const initialize = () =>
    $initializeOwnerBlog({ document: doc, sections: [section] }, ids);
  instance.update(initialize, {
    discrete: true,
  });
  instance.update(initialize, {
    discrete: true,
  });
  instance.getEditorState().read(() => {
    assert.deepEqual($indexMonetization().get(id(3)), ["two three", "four"]);
    const serialized = $serializeBlogDocument(
      ids,
      () => id(4),
      new Set([id(3)]),
    );
    assert.deepEqual(
      serialized.blocks.map((block) =>
        block.runs.map((run) => run.text).join(""),
      ),
      ["One two three", "four five"],
    );
    assert.deepEqual(serialized.blocks[0].runs.at(-1).marks, ["bold"]);
    assert.doesNotThrow(() =>
      assertSafeSectionEdits(doc, serialized, [section], $indexMonetization()),
    );
    const safe = structuredClone(serialized);
    safe.blocks[1].runs.at(-1).text += " more";
    assert.doesNotThrow(() =>
      assertSafeSectionEdits(doc, safe, [section], $indexMonetization()),
    );
    const unsafe = structuredClone(serialized);
    unsafe.blocks[0].runs[0].text = "Changed ";
    assert.throws(
      () =>
        assertSafeSectionEdits(doc, unsafe, [section], $indexMonetization()),
      /Undo/i,
    );
  });
});
test("the editor initialization rejects inconsistent server section ranges", () => {
  const instance = editor();
  const document = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [{ text: "one two three", marks: [] }],
      },
    ],
  };
  const sections = [
    {
      id: id(2),
      selection: {
        kind: "text",
        range: {
          start: { block_id: id(1), offset_utf16: 0 },
          end: { block_id: id(1), offset_utf16: 99 },
        },
      },
    },
  ];
  assert.throws(
    () =>
      instance.update(
        () => $initializeOwnerBlog({ document, sections }, new Map()),
        { discrete: true },
      ),
    /invalid/i,
  );
});
test("editor boundary command keeps inserted text free at both ends and between adjacent sections", () => {
  for (const edge of ["start", "end", "adjacent"]) {
    const instance = editor();
    const ids = new Map();
    const text =
      edge === "adjacent"
        ? "one two threefour five six"
        : "before one two three after";
    const doc = {
      blocks: [
        { id: id(1), kind: "paragraph", runs: [{ text, marks: ["bold"] }] },
      ],
    };
    const make = (n, start, end) => ({
      id: id(n),
      price_minor: n * 100,
      selection: {
        kind: "text",
        range: {
          start: { block_id: id(1), offset_utf16: start },
          end: { block_id: id(1), offset_utf16: end },
        },
      },
    });
    const sections =
      edge === "adjacent"
        ? [make(2, 0, 13), make(3, 13, 26)]
        : [make(2, 7, 20)];
    instance.update(() => $restoreBlogDocument(doc, ids, sections), {
      discrete: true,
    });
    const unregister = registerPremiumBoundaryInsertion(instance);
    instance.update(
      () => {
        const marked = $getRoot()
          .getFirstChild()
          .getChildren()
          .find((node) => node.getType() === "mark");
        const node = marked.getFirstChild();
        node.select(
          edge === "start" ? 0 : node.getTextContentSize(),
          edge === "start" ? 0 : node.getTextContentSize(),
        );
        $getSelection().format = node.getFormat();
        let prevented = false;
        instance.dispatchCommand(BEFORE_INPUT_COMMAND, {
          inputType: "insertText",
          data: "X",
          isComposing: false,
          preventDefault() {
            prevented = true;
          },
        });
        assert.equal(prevented, true);
      },
      { discrete: true },
    );
    instance.getEditorState().read(() => {
      const current = $serializeBlogDocument(
        ids,
        undefined,
        new Set(sections.map((s) => s.id)),
      );
      const updated = $inlineSectionRanges(doc, current, sections, ids);
      assert.equal(
        validateTextRange(current, updated[0].selection.range).text,
        "one two three",
      );
      assert.equal(updated[0].id, id(2));
      assert.equal(updated[0].price_minor, 200);
      if (edge === "adjacent")
        assert.equal(
          validateTextRange(current, updated[1].selection.range).text,
          "four five six",
        );
      assert.ok(
        current.blocks[0].runs.every((run) => run.marks.includes("bold")),
      );
    });
    unregister();
  }
});
test("controlled insertion strictly inside a premium passage remains protected", () => {
  const instance = editor();
  const ids = new Map();
  const doc = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [{ text: "one two three", marks: [] }],
      },
    ],
  };
  const section = {
    id: id(2),
    price_minor: 500,
    selection: {
      kind: "text",
      range: {
        start: { block_id: id(1), offset_utf16: 0 },
        end: { block_id: id(1), offset_utf16: 13 },
      },
    },
  };
  instance.update(() => $restoreBlogDocument(doc, ids, [section]), {
    discrete: true,
  });
  const unregister = registerPremiumBoundaryInsertion(instance);
  const fallback = instance.registerCommand(
    CONTROLLED_TEXT_INSERTION_COMMAND,
    (value) => {
      $getSelection().insertText(value);
      return true;
    },
    COMMAND_PRIORITY_LOW,
  );
  instance.update(
    () => {
      $getRoot().getFirstChild().getFirstChild().getFirstChild().select(4, 4);
      instance.dispatchCommand(CONTROLLED_TEXT_INSERTION_COMMAND, "X");
    },
    { discrete: true },
  );
  instance.getEditorState().read(() => {
    const current = $serializeBlogDocument(
      ids,
      undefined,
      new Set([section.id]),
    );
    const [updated] = $inlineSectionRanges(doc, current, [section], ids);
    assert.equal(
      validateTextRange(current, updated.selection.range).text,
      "one Xtwo three",
    );
    assert.equal(updated.price_minor, 500);
  });
  unregister();
  fallback();
});
test("boundary-corrected ranges are sent in the atomic document PATCH", async () => {
  const instance = editor();
  const ids = new Map();
  const document = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [{ text: "one two three", marks: [] }],
      },
    ],
  };
  const section = {
    id: id(2),
    price_minor: 500,
    selection: {
      kind: "text",
      range: {
        start: { block_id: id(1), offset_utf16: 0 },
        end: { block_id: id(1), offset_utf16: 13 },
      },
    },
  };
  instance.update(() => $restoreBlogDocument(document, ids, [section]), {
    discrete: true,
  });
  const unregister = registerPremiumBoundaryInsertion(instance);
  instance.update(
    () => {
      $getRoot().getFirstChild().getFirstChild().getFirstChild().select(0, 0);
      instance.dispatchCommand(CONTROLLED_TEXT_INSERTION_COMMAND, "X");
    },
    { discrete: true },
  );
  const body = instance.getEditorState().read(() => {
    const current = $serializeBlogDocument(
      ids,
      undefined,
      new Set([section.id]),
    );
    const ranges = $inlineSectionRanges(document, current, [section], ids);
    return {
      document: current,
      text_section_ranges: ranges.map((item) => ({
        section_id: item.id,
        range: item.selection.range,
      })),
    };
  });
  assert.equal(body.text_section_ranges[0].range.start.offset_utf16, 1);
  const oldFetch = globalThis.fetch;
  setCsrfToken("csrf");
  globalThis.fetch = async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body), body);
    assert.equal(options.headers.get("X-Expected-Revision"), "1");
    return new Response(JSON.stringify({ ...draft, revision: 2 }), {
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Context": context,
        "X-Content-Revision": "2",
      },
    });
  };
  try {
    await updateBlog(draft.id, body, { context, expectedRevision: 1 });
  } finally {
    globalThis.fetch = oldFetch;
    setCsrfToken(null);
    unregister();
  }
});
test("inline Lexical edits derive updated UTF-16 ranges while preserving section identity and price", () => {
  const instance = editor();
  const ids = new Map();
  const doc = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [{ text: "free one two three end", marks: [] }],
      },
    ],
  };
  const section = {
    id: id(2),
    price_minor: 550,
    selection: {
      kind: "text",
      range: {
        start: { block_id: id(1), offset_utf16: 5 },
        end: { block_id: id(1), offset_utf16: 18 },
      },
    },
  };
  instance.update(() => $restoreBlogDocument(doc, ids, [section]), {
    discrete: true,
  });
  instance.update(
    () => {
      const nodes = $getRoot().getFirstChild().getAllTextNodes();
      nodes[0].setTextContent("😀 " + nodes[0].getTextContent());
      nodes[1].setTextContent(
        nodes[1].getTextContent().replace("two", "two extra"),
      );
    },
    { discrete: true },
  );
  instance.getEditorState().read(() => {
    const current = $serializeBlogDocument(
      ids,
      undefined,
      new Set([section.id]),
    );
    const [updated] = $inlineSectionRanges(doc, current, [section], ids);
    assert.equal(updated.id, section.id);
    assert.equal(updated.price_minor, 550);
    assert.equal(updated.selection.range.start.offset_utf16, 8);
    assert.equal(
      validateTextRange(current, updated.selection.range).text,
      "one two extra three",
    );
  });
});
test("unsupported formatting is rejected instead of silently discarded", () => {
  const instance = editor();
  instance.update(
    () => {
      const text = $createTextNode("example");
      text.toggleFormat("strikethrough");
      $getRoot().clear().append($createParagraphNode().append(text));
    },
    { discrete: true },
  );
  assert.throws(
    () =>
      instance
        .getEditorState()
        .read(() => $serializeBlogDocument(new Map(), () => id(1))),
    /unsupported/i,
  );
});
test("UTF-16 ranges reject split surrogate pairs and permit touching edges", () => {
  const doc = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [{ text: "A😀B three words", marks: [] }],
      },
    ],
  };
  const range = (start, end) => ({
    start: { block_id: id(1), offset_utf16: start },
    end: { block_id: id(1), offset_utf16: end },
  });
  assert.equal(validateTextRange(doc, range(1, 3)).text, "😀");
  assert.throws(() => validateTextRange(doc, range(1, 2)));
  assert.equal(rangesOverlap(doc, range(0, 1), range(1, 3)), false);
  assert.equal(rangesOverlap(doc, range(0, 3), range(1, 4)), true);
  assert.throws(() => validateTextRange(doc, range(0, 4), { minimumWords: 3 }));
  assert.throws(() =>
    validateSectionRanges(doc, [
      { id: id(9), selection: { kind: "text", range: range(0, 3) } },
      { id: id(10), selection: { kind: "text", range: range(1, 4) } },
    ]),
  );
});
test("draft creation sends contract fields and idempotency context", async () => {
  const original = globalThis.fetch;
  setCsrfToken("csrf");
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "/api/v1/studio/blogs");
    assert.equal(options.method, "POST");
    assert.equal(options.headers.get("Idempotency-Key"), "0123456789abcdef");
    assert.equal(options.headers.get("X-Auth-Context"), context);
    assert.deepEqual(JSON.parse(options.body), { title: draft.title });
    return new Response(JSON.stringify(draft), {
      status: 201,
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Context": context,
        "X-Content-Revision": "1",
      },
    });
  };
  try {
    assert.equal(
      (
        await createBlog(
          { title: draft.title },
          { context, key: "0123456789abcdef" },
        )
      ).id,
      draft.id,
    );
  } finally {
    globalThis.fetch = original;
    setCsrfToken(null);
  }
});
test("draft save sends expected revision and explicit section remaps", async () => {
  const original = globalThis.fetch;
  setCsrfToken("csrf");
  const body = { document: { blocks: [] }, text_section_ranges: [] };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, `/api/v1/studio/contents/${draft.id}`);
    assert.equal(options.method, "PATCH");
    assert.equal(options.headers.get("X-Expected-Revision"), "1");
    assert.deepEqual(JSON.parse(options.body), body);
    return new Response(JSON.stringify({ ...draft, revision: 2 }), {
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Context": context,
        "X-Content-Revision": "2",
      },
    });
  };
  try {
    assert.equal(
      (await updateBlog(draft.id, body, { context, expectedRevision: 1 }))
        .revision,
      2,
    );
  } finally {
    globalThis.fetch = original;
    setCsrfToken(null);
  }
});
test("section request and confirmed highlight use the server identity and revision", async () => {
  const original = globalThis.fetch;
  setCsrfToken("csrf");
  const instance = editor();
  const ids = new Map();
  const document = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [{ text: "one two three four", marks: [] }],
      },
    ],
  };
  instance.update(() => $restoreBlogDocument(document, ids), {
    discrete: true,
  });
  let intent;
  instance.getEditorState().read(() => {
    const node = $getRoot().getFirstChild().getFirstChild();
    const selection = $createRangeSelection();
    selection.anchor.set(node.getKey(), 0, "text");
    selection.focus.set(node.getKey(), 13, "text");
    intent = $captureSelectionIntent(selection, document, ids, [], 0);
  });
  const body = {
    selection: { kind: "text", range: intent.range },
    price_minor: 550,
  };
  const section = {
    id: id(8),
    content_id: draft.id,
    selection: body.selection,
    price_minor: 550,
    currency: "INR",
  };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, `/api/v1/studio/contents/${draft.id}/sections`);
    assert.equal(options.method, "POST");
    assert.equal(options.headers.get("X-Expected-Revision"), "1");
    assert.equal(options.headers.get("X-Auth-Context"), context);
    assert.equal(options.headers.get("X-CSRFToken"), "csrf");
    assert.equal(options.headers.get("Idempotency-Key"), null);
    assert.deepEqual(JSON.parse(options.body), body);
    return new Response(JSON.stringify({ revision: 2, section }), {
      status: 201,
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Context": context,
        "X-Content-Revision": "2",
      },
    });
  };
  try {
    const result = await createTextSection(draft.id, body, {
      context,
      expectedRevision: 1,
    });
    const saved = applyConfirmedSectionHighlight(instance, {
      section: result.section,
      intent,
      document,
      sections: [],
      blockIds: ids,
    });
    assert.equal(result.revision, 2);
    assert.equal(saved[0].id, id(8));
    assert.equal(saved[0].price_minor, 550);
    instance
      .getEditorState()
      .read(() =>
        assert.deepEqual($indexMonetization().get(id(8)), ["one two three"]),
      );
    const restored = editor();
    restored.update(
      () => $initializeOwnerBlog({ document, sections: saved }, new Map()),
      { discrete: true },
    );
    restored
      .getEditorState()
      .read(() =>
        assert.deepEqual($indexMonetization().get(id(8)), ["one two three"]),
      );
  } finally {
    globalThis.fetch = original;
    setCsrfToken(null);
  }
});
test("multiple adjacent confirmed sections restore independently", () => {
  const instance = editor();
  const document = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [{ text: "one two threefour five six", marks: [] }],
      },
    ],
  };
  const section = (sectionId, start, end) => ({
    id: id(sectionId),
    selection: {
      kind: "text",
      range: {
        start: { block_id: id(1), offset_utf16: start },
        end: { block_id: id(1), offset_utf16: end },
      },
    },
  });
  instance.update(
    () =>
      $initializeOwnerBlog(
        { document, sections: [section(2, 0, 13), section(3, 13, 26)] },
        new Map(),
      ),
    { discrete: true },
  );
  instance.getEditorState().read(() => {
    assert.deepEqual($indexMonetization().get(id(2)), ["one two three"]);
    assert.deepEqual($indexMonetization().get(id(3)), ["four five six"]);
  });
});
test("confirmed highlights can be applied independently to adjacent selections", () => {
  const instance = editor();
  const ids = new Map();
  const document = {
    blocks: [
      {
        id: id(1),
        kind: "paragraph",
        runs: [{ text: "one two threefour five six", marks: [] }],
      },
    ],
  };
  instance.update(() => $restoreBlogDocument(document, ids), {
    discrete: true,
  });
  let sections = [];
  for (const sectionId of [2, 3]) {
    let intent;
    instance.getEditorState().read(() => {
      const node = $getRoot().getFirstChild().getAllTextNodes().at(-1);
      const selection = $createRangeSelection();
      selection.anchor.set(node.getKey(), 0, "text");
      selection.focus.set(node.getKey(), 13, "text");
      intent = $captureSelectionIntent(selection, document, ids, sections, 0);
    });
    const section = {
      id: id(sectionId),
      selection: { kind: "text", range: intent.range },
    };
    sections = applyConfirmedSectionHighlight(instance, {
      section,
      intent,
      document,
      sections,
      blockIds: ids,
    });
  }
  instance.getEditorState().read(() => {
    assert.deepEqual($indexMonetization().get(id(2)), ["one two three"]);
    assert.deepEqual($indexMonetization().get(id(3)), ["four five six"]);
  });
});
test("unpriced section creation rejects a mismatched server section", async () => {
  const original = globalThis.fetch;
  setCsrfToken("csrf");
  const selection = {
    kind: "text",
    range: {
      start: { block_id: id(1), offset_utf16: 0 },
      end: { block_id: id(1), offset_utf16: 13 },
    },
  };
  const body = { selection, price_minor: null };
  let section = {
    id: id(2),
    content_id: draft.id,
    selection,
    price_minor: null,
    currency: "INR",
  };
  globalThis.fetch = async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body), body);
    return new Response(JSON.stringify({ revision: 2, section }), {
      status: 201,
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Context": context,
        "X-Content-Revision": "2",
      },
    });
  };
  try {
    assert.equal(
      (
        await createTextSection(draft.id, body, {
          context,
          expectedRevision: 1,
        })
      ).section.price_minor,
      null,
    );
    section = { ...section, content_id: id(99) };
    await assert.rejects(
      createTextSection(draft.id, body, { context, expectedRevision: 1 }),
      /inconsistent/,
    );
  } finally {
    globalThis.fetch = original;
    setCsrfToken(null);
  }
});
test("preview rejects stale revisions and locked fragments containing text", async () => {
  const original = globalThis.fetch;
  let data = preview;
  globalThis.fetch = async () =>
    new Response(JSON.stringify(data), {
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Context": context,
        "X-Content-Revision": "5",
      },
    });
  try {
    assert.equal(
      (await getBlogPreview(draft.id, { context, expectedRevision: 5 }))
        .revision,
      5,
    );
    await assert.rejects(
      getBlogPreview(draft.id, { context, expectedRevision: 4 }),
    );
    data = {
      ...preview,
      blocks: [
        {
          ...preview.blocks[0],
          fragments: [
            {
              kind: "locked",
              section_id: preview.sections[0].id,
              text: "private",
            },
          ],
        },
      ],
    };
    await assert.rejects(
      getBlogPreview(draft.id, { context, expectedRevision: 5 }),
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("inline premium deletion retains identity and remaps UTF-16 offsets", () => {
  const instance = editor();
  const ids = new Map();
  const doc = { blocks: [{ id: id(1), kind: "paragraph", runs: [{ text: "free one two three end", marks: [] }] }] };
  const section = { id: id(2), price_minor: 550, selection: { kind: "text", range: { start: { block_id: id(1), offset_utf16: 5 }, end: { block_id: id(1), offset_utf16: 18 } } } };
  instance.update(() => $restoreBlogDocument(doc, ids, [section]), { discrete: true });
  instance.update(() => {
    const nodes = $getRoot().getFirstChild().getAllTextNodes();
    nodes[0].select(0, 1);
    $getSelection().removeText();
    const premium = $getRoot().getFirstChild().getAllTextNodes()[1];
    premium.select(4, 7);
    $getSelection().removeText();
  }, { discrete: true });
  instance.getEditorState().read(() => {
    const current = $serializeBlogDocument(ids, undefined, new Set([section.id]));
    const [updated] = $inlineSectionRanges(doc, current, [section], ids);
    assert.equal(updated.id, section.id);
    assert.equal(updated.price_minor, 550);
    assert.equal(updated.selection.range.start.offset_utf16, 4);
    assert.equal(validateTextRange(current, updated.selection.range).text, "one  three");
  });
});

test("safe preview validates premium identity and INR prices", async () => {
  const original = globalThis.fetch;
  let data = structuredClone(preview);
  globalThis.fetch = async () => new Response(JSON.stringify(data), { headers: {
    "Content-Type": "application/json", "X-Auth-Context": context, "X-Content-Revision": "5",
  } });
  try {
    assert.ok(data.sections.length);
    data.sections[0].price_minor = null;
    assert.equal((await getBlogPreview(draft.id, { context, expectedRevision: 5 })).sections[0].price_minor, null);
    data.sections[0].price_minor = 0;
    await assert.rejects(getBlogPreview(draft.id, { context, expectedRevision: 5 }));
    data.sections[0].price_minor = 100;
    data.sections.push({ ...data.sections[0] });
    await assert.rejects(getBlogPreview(draft.id, { context, expectedRevision: 5 }));
  } finally { globalThis.fetch = original; }
});
