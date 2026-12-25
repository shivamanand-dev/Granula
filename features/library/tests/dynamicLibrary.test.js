import test from "node:test";
import assert from "node:assert/strict";
import { fetchLibraryRecords } from "../services/library.service.js";
import { studioPreviewRevision } from "../../image/services/image.service.js";
import {
  publicationRecords,
  purchaseRecords,
  selectLibraryItems,
} from "../utils/libraryData.js";

const context = "session-one";
const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
const owner = "owner";
const publication = (
  number,
  status = "published",
  type = "blog",
  creator = owner,
) => ({
  id: id(number),
  title: `Title ${number}`,
  description: "Public description",
  category: "art",
  creator: { id: creator },
  type,
  status,
  published_at: `2026-01-0${number}T00:00:00Z`,
});
const purchase = (number, section = number) => ({
  entitlement_id: id(number + 10),
  section_id: id(section + 20),
  content_id: id(3),
  content_title: "A picture",
  content_type: "image",
  content_status: "published",
  creator: { display_name: "Creator" },
  currency: "INR",
  amount_minor: 500,
  granted_at: `2026-01-0${number}T00:00:00Z`,
});

test("authenticated owner request follows documented status and pagination", async () => {
  const original = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push(url);
    assert.equal(options.credentials, "include");
    assert.equal(options.cache, "no-store");
    const page = requests.length;
    return new Response(
      JSON.stringify({
        page,
        next_page: page === 1 ? 2 : null,
        results: [publication(page)],
      }),
      {
        headers: {
          "Content-Type": "application/json",
          "X-Auth-Context": context,
        },
      },
    );
  };
  try {
    assert.equal(
      (await fetchLibraryRecords("publications", { context })).length,
      2,
    );
    assert.deepEqual(requests, [
      "/api/v1/studio/contents?page=1&page_size=100&status=published",
      "/api/v1/studio/contents?page=2&page_size=100&status=published",
    ]);
  } finally {
    globalThis.fetch = original;
  }
});

test("purchases request and account context are enforced", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.equal(url, "/api/v1/library/purchases?page=1&page_size=100");
    return new Response(
      JSON.stringify({ page: 1, next_page: null, results: [purchase(1)] }),
      {
        headers: {
          "Content-Type": "application/json",
          "X-Auth-Context": "other-account",
        },
      },
    );
  };
  try {
    await assert.rejects(fetchLibraryRecords("purchases", { context }), {
      code: "AUTH_CONTEXT_CHANGED",
    });
  } finally {
    globalThis.fetch = original;
  }
});

test("only unique published owner blogs and images survive lifecycle changes", () => {
  const records = [
    publication(1),
    publication(2, "draft"),
    publication(3, "unpublished"),
    publication(4, "published", "image"),
    publication(5, "published", "blog", "other"),
    publication(1),
  ];
  assert.deepEqual(
    publicationRecords(records, owner).map((item) => item.id),
    [id(1), id(4)],
  );
  records[2].status = "published";
  assert.equal(publicationRecords(records, owner).length, 3);
});

test("search, type and publication date sorting cover the complete collection", () => {
  const items = publicationRecords(
    [publication(1), publication(2, "published", "image"), publication(3)],
    owner,
  );
  const select = (options) =>
    selectLibraryItems(items, {
      type: "all",
      query: "",
      sort: "recent",
      view: "publications",
      ...options,
    });
  assert.deepEqual(
    select({}).map((item) => item.id),
    [id(3), id(2), id(1)],
  );
  assert.deepEqual(
    select({ type: "image", query: "ART" }).map((item) => item.id),
    [id(2)],
  );
  assert.deepEqual(
    select({ sort: "title-asc" }).map((item) => item.id),
    [id(1), id(2), id(3)],
  );
  assert.equal(select({ query: "missing" }).length, 0);
});

test("purchased sections group independently and retain historical amounts", () => {
  const items = purchaseRecords([purchase(1), purchase(2), purchase(1)]);
  assert.equal(items.length, 1);
  assert.equal(items[0].purchasedUnitIds.length, 2);
  assert.equal(items[0].paidPaise, 1000);
  assert.equal(items[0].lastPurchasedAt, purchase(2).granted_at);
  assert.deepEqual(purchaseRecords([]), []);
});

test("only the documented revision-pinned owner preview can supply a thumbnail", () => {
  const item = {
    id: id(1),
    type: "image",
    revision: 3,
    preview_url: `/api/v1/studio/contents/${id(1)}/preview-image/?revision=3`,
  };
  assert.equal(studioPreviewRevision(item), 3);
  assert.equal(
    studioPreviewRevision({
      ...item,
      preview_url: `/api/v1/studio/contents/${id(1)}/original-image/`,
    }),
    null,
  );
  assert.equal(
    studioPreviewRevision({
      ...item,
      preview_url: "https://example.com/private.png",
    }),
    null,
  );
});

test("failed or malformed pages do not become empty success", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ page: 1, next_page: 1, results: [] }), {
        headers: {
          "Content-Type": "application/json",
          "X-Auth-Context": context,
        },
      });
    await assert.rejects(fetchLibraryRecords("publications", { context }), {
      code: "INVALID_RESPONSE",
    });
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          error: { code: "UNAUTHENTICATED", message: "Sign in" },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      );
    await assert.rejects(fetchLibraryRecords("purchases", { context }), {
      status: 401,
    });
  } finally {
    globalThis.fetch = original;
  }
});
