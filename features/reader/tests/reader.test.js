import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  getAuthorizedSection,
  pngDimensions,
  validateDetail,
} from "../services/content.service.js";
import {
  dateRangeValid,
  getDashboard,
  getTransactions,
} from "../services/account.service.js";
import {
  createOrder,
  PAYMENT_EXECUTION_ENABLED,
} from "../services/payment.service.js";

const api = JSON.parse(
  readFileSync(
    new URL("../../../docs/endpoints/Granula_OpenAPI_v1.json", import.meta.url),
  ),
);
const examples = (path) =>
  api.paths[path].get.responses["200"].content["application/json"].examples;
const blog = examples("/content/{content_id}/").default.value;
const image = examples("/content/{content_id}/").image_guest.value;
const access = examples("/sections/{section_id}/access/").default.value;
const text = examples("/sections/{section_id}/content/").default.value;
const context = "session-test";
const headers = {
  "Content-Type": "application/json",
  "X-Auth-Context": context,
};

test("public blog and image details validate identities, geometry and safe media paths", () => {
  assert.equal(validateDetail(blog, blog.id), blog);
  assert.equal(validateDetail(image, image.id), image);
  assert.throws(() => validateDetail(image, blog.id));
  assert.throws(() =>
    validateDetail(
      {
        ...image,
        image: {
          ...image.image,
          preview_url: `/api/v1/studio/contents/${image.id}/original-image/`,
        },
      },
      image.id,
    ),
  );
  const sections = image.sections.map((s) => ({ ...s, rect: { ...s.rect } }));
  sections[1].rect = { ...sections[0].rect };
  assert.throws(() => validateDetail({ ...image, sections }, image.id));
  assert.throws(() =>
    validateDetail(
      {
        ...blog,
        blocks: [
          {
            ...blog.blocks[0],
            fragments: [
              {
                kind: "locked",
                section_id: blog.sections[0].id,
                text: "hidden",
              },
            ],
          },
        ],
      },
      blog.id,
    ),
  );
});

test("protected text is retrieved only after matching access and session context", async () => {
  const original = globalThis.fetch;
  const paths = [];
  globalThis.fetch = async (url) => {
    paths.push(url);
    return new Response(JSON.stringify(paths.length === 1 ? access : text), {
      headers,
    });
  };
  try {
    const value = await getAuthorizedSection({
      contentId: blog.id,
      sectionId: access.section_id,
      kind: "text",
      context,
    });
    assert.equal(value.parts[0].runs[0].text, "Keep this secret.");
    assert.deepEqual(paths, [
      `/api/v1/sections/${access.section_id}/access`,
      `/api/v1/sections/${access.section_id}/content`,
    ]);
  } finally {
    globalThis.fetch = original;
  }
});

test("locked, mismatched, or changed-session access never retrieves protected data", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async () => {
      calls++;
      return new Response(
        JSON.stringify({ ...access, status: "locked", content_url: null }),
        { headers },
      );
    };
    assert.deepEqual(
      await getAuthorizedSection({
        contentId: blog.id,
        sectionId: access.section_id,
        kind: "text",
        context,
      }),
      { status: "locked" },
    );
    assert.equal(calls, 1);
    globalThis.fetch = async () => {
      calls++;
      return new Response(JSON.stringify(access), {
        headers: { ...headers, "X-Auth-Context": "other" },
      });
    };
    await assert.rejects(
      getAuthorizedSection({
        contentId: blog.id,
        sectionId: access.section_id,
        kind: "text",
        context,
      }),
      { code: "AUTH_CONTEXT_CHANGED" },
    );
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = original;
  }
});

test("independently authorized image crops must match section geometry and PNG dimensions", async () => {
  const original = globalThis.fetch;
  const authorization = examples("/sections/{section_id}/access/").image_owner
    .value;
  const metadata = examples("/sections/{section_id}/content/").image.value;
  function png(width, height) {
    const bytes = new Uint8Array(24);
    bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
    bytes.set([73, 72, 68, 82], 12);
    const view = new DataView(bytes.buffer);
    view.setUint32(16, width);
    view.setUint32(20, height);
    return bytes;
  }
  let width = metadata.rect.width;
  let calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    if (url.endsWith("/access"))
      return new Response(JSON.stringify(authorization), { headers });
    if (url.endsWith("/content"))
      return new Response(JSON.stringify(metadata), { headers });
    return new Response(png(width, metadata.rect.height), {
      headers: { "Content-Type": "image/png", "X-Auth-Context": context },
    });
  };
  try {
    const args = {
      contentId: image.id,
      sectionId: metadata.section_id,
      kind: "image_region",
      rect: metadata.rect,
      context,
    };
    assert.equal((await getAuthorizedSection(args)).status, "owner");
    assert.deepEqual(
      calls.map((path) => path.split("/").pop()),
      ["access", "content", "image"],
    );
    width += 1;
    calls = [];
    await assert.rejects(getAuthorizedSection(args), {
      code: "INVALID_RESPONSE",
    });
    calls = [];
    await assert.rejects(
      getAuthorizedSection({
        ...args,
        rect: { ...metadata.rect, x: metadata.rect.x + 1 },
      }),
      { code: "INVALID_RESPONSE" },
    );
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = original;
  }
});

test("PNG dimensions and UTC date ranges are validated", async () => {
  const bytes = new Uint8Array(24);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  bytes.set([73, 72, 68, 82], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, 200);
  view.setUint32(20, 150);
  assert.deepEqual(await pngDimensions(new Blob([bytes])), {
    width: 200,
    height: 150,
  });
  assert.equal(dateRangeValid("2026-01-01", "2026-03-31"), true);
  assert.equal(dateRangeValid("2026-01-01", "2026-04-01"), false);
  assert.equal(dateRangeValid("2026-02-30", "2026-03-01"), false);
});

test("creator and transaction reads require the current auth context", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const path = url.includes("dashboard")
      ? "/creator/dashboard/"
      : "/library/transactions/";
    return new Response(JSON.stringify(examples(path).default.value), {
      headers,
    });
  };
  try {
    assert.equal((await getDashboard({ context })).lifetime.views, 3);
    assert.equal(
      (await getTransactions({ context })).results[0].amount_minor,
      500,
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("payment execution remains closed without making a request", () => {
  assert.equal(PAYMENT_EXECUTION_ENABLED, false);
  assert.throws(
    () =>
      createOrder({
        sectionId: access.section_id,
        priceMinor: 500,
        context,
        key: "0123456789abcdef",
      }),
    { code: "PAYMENTS_UNAVAILABLE" },
  );
});

test("public blog projection excludes unexpected private fields at every level", async () => {
  const { publicBlogProjection } = await import("../services/content.service.js");
  const input = structuredClone(blog);
  input.document = { text: "private owner source" };
  input.creator.secret = "private creator field";
  input.sections[0].selection = { text: "private selection" };
  input.blocks[0].private = "private block";
  const free = input.blocks.flatMap((block) => block.fragments).find((fragment) => fragment.kind === "free");
  free.private = "private fragment";
  free.runs[0].private = "private run";
  const projected = publicBlogProjection(validateDetail(input, input.id));
  assert.doesNotMatch(JSON.stringify(projected), /private/);
  assert.deepEqual(projected.blocks[0].fragments.map((fragment) => fragment.kind), blog.blocks[0].fragments.map((fragment) => fragment.kind));
});

test("public blog rejects repeated block IDs and duplicate section tokens in a block", () => {
  const duplicateBlock = structuredClone(blog);
  duplicateBlock.blocks.push(structuredClone(duplicateBlock.blocks[0]));
  assert.throws(() => validateDetail(duplicateBlock, blog.id));
  const duplicateToken = structuredClone(blog);
  const block = duplicateToken.blocks.find((entry) => entry.fragments.some((fragment) => fragment.kind === "locked"));
  block.fragments.push(structuredClone(block.fragments.find((fragment) => fragment.kind === "locked")));
  assert.throws(() => validateDetail(duplicateToken, blog.id));
});
