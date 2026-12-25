import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHeadlessEditor } from "@lexical/headless";
import { $createParagraphNode, $createTextNode, $getRoot } from "lexical";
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
} from "../services/blog.service.js";
import { setCsrfToken } from "../../../lib/api/csrf.js";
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
