import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setCsrfToken } from "../../../lib/api/csrf.js";
import {
  createSection,
  getOwnedImage,
  getOwnerOriginal,
  uploadImage,
} from "../services/image.service.js";

const fixture = JSON.parse(
  readFileSync(
    new URL(
      "../../../docs/endpoints/Granula_API_mock_fixtures.json",
      import.meta.url,
    ),
  ),
).scenario.image_draft;
const context = "test-session-context";
const headers = {
  "Content-Type": "application/json",
  "X-Auth-Context": context,
  "X-Content-Revision": "5",
};

test("owner detail validates contract fixture and revision", async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, `/api/v1/studio/contents/${fixture.id}`);
    assert.equal(options.credentials, "include");
    assert.equal(options.cache, "no-store");
    return new Response(JSON.stringify(fixture), { headers });
  };
  try {
    assert.deepEqual(await getOwnedImage(fixture.id, { context }), fixture);
  } finally {
    globalThis.fetch = previous;
  }
});

test("upload sends multipart without setting a boundary and preserves idempotency", async () => {
  const previous = globalThis.fetch;
  const form = new FormData();
  form.append("title", "A study in light");
  form.append("file", new Blob(["image"], { type: "image/png" }), "image.png");
  setCsrfToken("csrf-test");
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "/api/v1/studio/images");
    assert.equal(options.method, "POST");
    assert.equal(options.body, form);
    assert.equal(options.headers.get("Content-Type"), null);
    assert.equal(
      options.headers.get("Idempotency-Key"),
      "01234567-89ab-4cde-8f00-0123456789ab",
    );
    assert.equal(options.headers.get("X-CSRFToken"), "csrf-test");
    assert.equal(options.headers.get("X-Auth-Context"), context);
    return new Response(JSON.stringify(fixture), { status: 201, headers });
  };
  try {
    await uploadImage({
      form,
      context,
      key: "01234567-89ab-4cde-8f00-0123456789ab",
    });
  } finally {
    globalThis.fetch = previous;
    setCsrfToken(null);
  }
});

test("section writes include authoritative revision and do not retry conflicts", async () => {
  const previous = globalThis.fetch;
  let calls = 0;
  setCsrfToken("csrf-test");
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.equal(url, `/api/v1/studio/contents/${fixture.id}/sections`);
    assert.equal(options.headers.get("X-Expected-Revision"), "5");
    assert.deepEqual(JSON.parse(options.body), {
      selection: {
        kind: "image_region",
        rect: { x: 0, y: 0, width: 10, height: 10 },
      },
      price_minor: null,
    });
    return new Response(
      JSON.stringify({ error: { code: "STALE_REVISION", message: "Changed" } }),
      { status: 412, headers: { "Content-Type": "application/json" } },
    );
  };
  try {
    await assert.rejects(
      createSection(
        fixture.id,
        {
          selection: {
            kind: "image_region",
            rect: { x: 0, y: 0, width: 10, height: 10 },
          },
          price_minor: null,
        },
        { context, revision: 5 },
      ),
      { status: 412 },
    );
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = previous;
    setCsrfToken(null);
  }
});

test("owner image rejects mismatched revisions and non-PNG bytes", async () => {
  const previous = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), {
        headers: {
          "Content-Type": "image/png",
          "X-Auth-Context": context,
          "X-Content-Revision": "6",
        },
      });
    await assert.rejects(
      getOwnerOriginal(fixture.id, { context, revision: 5 }),
      { code: "INVALID_RESPONSE" },
    );
    globalThis.fetch = async () =>
      new Response("not an image", {
        headers: {
          "Content-Type": "image/png",
          "X-Auth-Context": context,
          "X-Content-Revision": "5",
        },
      });
    await assert.rejects(
      getOwnerOriginal(fixture.id, { context, revision: 5 }),
      { code: "INVALID_RESPONSE" },
    );
  } finally {
    globalThis.fetch = previous;
  }
});
