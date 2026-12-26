import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  appendUniquePosts,
  buildExplorePath,
  getPublicPreview,
  listPublished,
  safePublicPreviewPath,
  validatePublicPage,
} from "../services/explore.service.js";

const openapi = JSON.parse(
  readFileSync(
    new URL("../../../docs/endpoints/Granula_OpenAPI_v1.json", import.meta.url),
  ),
);
const examples =
  openapi.paths["/content/"].get.responses["200"].content["application/json"]
    .examples;
const page = examples.default.value;

test("queries use only documented type, category, search and pagination parameters", () => {
  assert.equal(buildExplorePath({}), "/content/?page=1&page_size=20");
  assert.equal(
    buildExplorePath({ type: "blog" }),
    "/content/?page=1&page_size=20&type=blog",
  );
  assert.equal(
    buildExplorePath({
      type: "image",
      category: "photography",
      query: "light & sky",
      page: 2,
      pageSize: 10,
    }),
    "/content/?page=2&page_size=10&type=image&category=photography&q=light+%26+sky",
  );
  assert.throws(() => buildExplorePath({ type: "video" }));
  assert.throws(() => buildExplorePath({ query: "x".repeat(101) }));
});

test("public request is credentialed, no-store, and validates the supplied fixture", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "/api/v1/content/?page=1&page_size=20");
    assert.equal(options.credentials, "include");
    assert.equal(options.cache, "no-store");
    return new Response(JSON.stringify(page), {
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    assert.deepEqual(await listPublished({}), page);
  } finally {
    globalThis.fetch = original;
  }
});

test("guest final and exact-ten fixtures honor the backend restriction signal", () => {
  const more = validatePublicPage(examples.guest_final.value, 2);
  const exact = validatePublicPage(examples.guest_exact.value, 2);
  assert.equal(more.next_page, null);
  assert.equal(more.login_required_for_more, true);
  assert.equal(exact.login_required_for_more, false);
  assert.equal(exact.next_page, null);
});

test("malformed pages and unsupported content cannot become successful results", () => {
  assert.throws(() => validatePublicPage({ ...page, page: 2 }, 1));
  assert.throws(() =>
    validatePublicPage(
      { ...page, login_required_for_more: true, next_page: 2 },
      1,
    ),
  );
  assert.throws(() =>
    validatePublicPage(
      { ...page, results: [{ ...page.results[0], type: "audio" }] },
      1,
    ),
  );
  assert.throws(() =>
    validatePublicPage(
      { ...page, results: [{ ...page.results[0], category: undefined }] },
      1,
    ),
  );
  assert.equal(
    validatePublicPage(
      { ...page, results: [{ ...page.results[0], category: null }] },
      1,
    ).results[0].category,
    null,
  );
});

test("appending pages preserves backend ordering and removes duplicate IDs", () => {
  const [a, b] = page.results;
  assert.deepEqual(appendUniquePosts([a], [a, b, b]), [a, b]);
});

test("safe preview requires the exact same-origin content path and never requests originals", async () => {
  const image = page.results[1];
  assert.equal(safePublicPreviewPath(image), image.preview_url);
  assert.equal(
    safePublicPreviewPath({
      ...image,
      preview_url: "/api/v1/studio/contents/x/original-image/",
    }),
    null,
  );
  assert.equal(
    safePublicPreviewPath({
      ...image,
      preview_url: image.preview_url.replace(image.id, page.results[0].id),
    }),
    null,
  );
  assert.equal(
    safePublicPreviewPath({
      ...image,
      preview_url: `https://example.com${image.preview_url}`,
    }),
    null,
  );
  await assert.rejects(
    getPublicPreview({
      ...image,
      preview_url: "/api/v1/studio/original-image/",
    }),
    { code: "INVALID_RESPONSE" },
  );
});

test("aborted feed requests do not return stale results", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (_url, options) =>
    new Promise((_resolve, reject) => {
      if (options.signal.aborted)
        reject(new DOMException("Aborted", "AbortError"));
      else
        options.signal.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        );
    });
  try {
    const controller = new AbortController();
    const pending = listPublished({}, { signal: controller.signal });
    controller.abort();
    await assert.rejects(pending, { name: "AbortError" });
  } finally {
    globalThis.fetch = original;
  }
});

test("discovery discards unexpected private payload fields", async () => {
  const original = globalThis.fetch;
  const unsafe = structuredClone(page);
  unsafe.results[0].document = { text: "private source" };
  unsafe.results[0].creator.private = "private creator";
  globalThis.fetch = async () => new Response(JSON.stringify(unsafe), { headers: { "Content-Type": "application/json" } });
  try { assert.doesNotMatch(JSON.stringify(await listPublished({})), /private/); }
  finally { globalThis.fetch = original; }
});
