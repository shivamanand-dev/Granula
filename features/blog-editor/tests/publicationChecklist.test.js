import test from "node:test";
import assert from "node:assert/strict";
import { blogPublicationChecklist } from "../utils/publicationChecklist.js";
const document = { blocks: [{ id: "00000000-0000-4000-8000-000000000001", kind: "paragraph", runs: [{ text: "A story", marks: [] }] }] };
const base = { title: "Story", document, sections: [], revision: 3, previewRevision: 3, saved: true, pending: false, blocked: false };
test("free blog is ready only with current preview and confirmed saved state", () => {
  const ready = (value) => blogPublicationChecklist(value).every((item) => item.ok);
  assert.equal(ready(base), true);
  for (const changes of [{ previewRevision: 2 }, { pending: true }, { blocked: true }, { saved: false }, { title: "" }]) assert.equal(ready({ ...base, ...changes }), false);
});
test("unpriced premium section is rejected", () => {
  const list = blogPublicationChecklist({ ...base, sections: [{ currency: "INR", price_minor: null }] });
  assert.equal(list.find((item) => item.label.includes("prices")).ok, false);
});
