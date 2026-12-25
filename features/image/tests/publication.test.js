import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setCsrfToken } from "../../../lib/api/csrf.js";
import {
  getImagePreview,
  getSafePreviewImage,
  publishImage,
  unpublishImage,
  studioPreviewRevision,
} from "../services/image.service.js";
import {
  publicationIssues,
  visiblePublicationIssues,
} from "../utils/publicationValidation.js";
import { editorCapabilities } from "../utils/editorCapabilities.js";

const fixture = JSON.parse(
  readFileSync(
    new URL(
      "../../../docs/endpoints/Granula_API_mock_fixtures.json",
      import.meta.url,
    ),
  ),
);
const spec = JSON.parse(
  readFileSync(
    new URL("../../../docs/endpoints/Granula_OpenAPI_v1.json", import.meta.url),
  ),
);
const content = fixture.scenario.image_draft;
const preview =
  spec.paths["/studio/contents/{content_id}/preview/"].get.responses["200"]
    .content["application/json"].examples.image.value;
const context = "context-test";
const headers = {
  "Content-Type": "application/json",
  "X-Auth-Context": context,
  "X-Content-Revision": String(content.revision),
};
const options = {
  userId: content.creator.id,
  status: "Saved",
  busy: false,
  previewRevision: content.revision,
};

test("Studio accepts only the documented revision-pinned safe preview URL", () => {
  const item = {
    id: content.id,
    type: "image",
    revision: content.revision,
    preview_url: preview.image.preview_url,
  };
  assert.equal(studioPreviewRevision(item), content.revision);
  assert.equal(
    studioPreviewRevision({
      ...item,
      preview_url: `/api/v1/studio/contents/${content.id}/original-image/`,
    }),
    null,
  );
  assert.equal(
    studioPreviewRevision({
      ...item,
      preview_url: "https://example.test/image.png",
    }),
    null,
  );
  assert.equal(
    studioPreviewRevision({ ...item, revision: content.revision + 1 }),
    null,
  );
  assert.equal(studioPreviewRevision({ ...item, preview_url: null }), null);
});

test("publication checklist does not flash stale preview warnings while submitting", () => {
  const submittingIssues = publicationIssues(content, {
    ...options,
    busy: true,
    previewRevision: null,
  });
  assert.ok(submittingIssues.length > 0);
  assert.deepEqual(visiblePublicationIssues(submittingIssues, true), []);
  assert.deepEqual(
    visiblePublicationIssues(submittingIssues, false),
    submittingIssues,
  );
  assert.deepEqual(publicationIssues(content, options), []);
});

test("safe preview metadata matches owner identity, revision and locked regions", async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.equal(url, `/api/v1/studio/contents/${content.id}/preview`);
    return new Response(JSON.stringify(preview), { headers });
  };
  try {
    assert.equal(
      (await getImagePreview(content, { context })).sections[0].access,
      "locked",
    );
  } finally {
    globalThis.fetch = previous;
  }
});
test("unsafe media URL or unlocked region is rejected", async () => {
  const previous = globalThis.fetch;
  try {
    for (const change of [
      (p) => {
        p.image.preview_url = "/unsafe";
      },
      (p) => {
        p.sections[0].access = "owner";
      },
      (p) => {
        p.revision++;
      },
      (p) => {
        p.id = "wrong";
      },
    ]) {
      const input = structuredClone(preview);
      change(input);
      globalThis.fetch = async () =>
        new Response(JSON.stringify(input), { headers });
      await assert.rejects(getImagePreview(content, { context }));
    }
  } finally {
    globalThis.fetch = previous;
  }
});
test("safe image request pins revision and validates authentication context", async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = async (url, request) => {
    assert.equal(
      url,
      `/api/v1/studio/contents/${content.id}/preview-image?revision=5`,
    );
    assert.equal(request.credentials, "include");
    return new Response(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), {
      headers: { ...headers, "Content-Type": "image/png" },
    });
  };
  try {
    assert.equal(
      (await getSafePreviewImage(content.id, 5, { context })).type,
      "image/png",
    );
    await assert.rejects(
      getSafePreviewImage(content.id, 5, { context: "other" }),
    );
  } finally {
    globalThis.fetch = previous;
  }
});
test("publication permits zero regions and rejects unpriced, overlap and pending state", () => {
  assert.deepEqual(
    publicationIssues({ ...content, sections: [] }, options),
    [],
  );
  assert.deepEqual(publicationIssues(content, options), []);
  assert.ok(
    publicationIssues(
      { ...content, sections: [{ ...content.sections[0], price_minor: null }] },
      options,
    ).length,
  );
  assert.ok(
    publicationIssues(
      {
        ...content,
        sections: [
          content.sections[0],
          { ...content.sections[1], selection: content.sections[0].selection },
        ],
      },
      options,
    ).length,
  );
  assert.ok(
    publicationIssues(content, { ...options, pendingInput: true }).length,
  );
  assert.ok(
    publicationIssues(content, { ...options, previewRevision: 4 }).length,
  );
});
test("publication requires the owner, a current preview and an eligible saved revision", () => {
  for (const settings of [
    { ...options, userId: "other" },
    { ...options, status: "Synchronization required" },
    { ...options, busy: true },
    { ...options, previewRevision: null },
  ])
    assert.ok(publicationIssues(content, settings).length);
  assert.ok(publicationIssues({ ...content, id: "invalid" }, options).length);
  assert.ok(
    publicationIssues({ ...content, status: "published" }, options).length,
  );
  assert.deepEqual(
    publicationIssues({ ...content, status: "unpublished" }, options),
    [],
  );
});
test("first publication permanently disables geometry while retaining price editing", () => {
  for (const status of ["published", "unpublished"]) {
    const capabilities = editorCapabilities({
      status,
      firstPublishedAt: "2026-01-01T00:00:00Z",
    });
    assert.equal(capabilities.geometry, false);
    assert.equal(capabilities.metadata, false);
    assert.equal(capabilities.deleteRegion, false);
    assert.equal(capabilities.ai, false);
    assert.equal(capabilities.price, true);
  }
});
test("publish and unpublish use bodyless revision-pinned mutations", async () => {
  const previous = globalThis.fetch;
  setCsrfToken("csrf");
  try {
    for (const [method, operation] of [
      ["publish", publishImage],
      ["unpublish", unpublishImage],
    ]) {
      globalThis.fetch = async (url, request) => {
        assert.equal(url, `/api/v1/studio/contents/${content.id}/${method}`);
        assert.equal(request.method, "POST");
        assert.equal(request.body, undefined);
        assert.equal(request.headers.get("X-Expected-Revision"), "5");
        assert.equal(request.headers.get("X-Auth-Context"), context);
        assert.equal(request.headers.get("X-CSRFToken"), "csrf");
        return new Response(JSON.stringify(content), { headers });
      };
      await operation(content.id, { context, revision: 5 });
    }
  } finally {
    globalThis.fetch = previous;
    setCsrfToken(null);
  }
});
