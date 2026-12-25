import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  fingerprintUpload,
  readUploadRecovery,
  saveUploadRecovery,
  clearUploadRecovery,
} from "../services/uploadRecovery.js";
import { canReapplyIntent } from "../state/conflictRecovery.js";

const content = JSON.parse(
  readFileSync(
    new URL(
      "../../../docs/endpoints/Granula_API_mock_fixtures.json",
      import.meta.url,
    ),
  ),
).scenario.image_draft;
const storage = () => {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) || null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
    data,
  };
};
const file = (text) =>
  Object.assign(new Blob([text], { type: "image/png" }), { name: "image.png" });

test("upload recovery stores only scoped identity and a payload fingerprint", async () => {
  const store = storage();
  const metadata = {
    title: "Private title",
    description: "Private description",
    category: "art",
  };
  const hash = await fingerprintUpload(
    file("image bytes"),
    metadata,
    webcrypto,
  );
  assert.equal(
    hash,
    await fingerprintUpload(file("image bytes"), metadata, webcrypto),
  );
  assert.notEqual(
    hash,
    await fingerprintUpload(file("other bytes"), metadata, webcrypto),
  );
  assert.notEqual(
    hash,
    await fingerprintUpload(
      file("image bytes"),
      { ...metadata, title: "Changed" },
      webcrypto,
    ),
  );
  const record = {
    key: "00000000-0000-4000-8000-000000000091",
    payloadHash: hash,
    createdAt: 1000,
    contentId: null,
  };
  saveUploadRecovery(store, "account-a", record);
  assert.deepEqual(readUploadRecovery(store, "account-a"), record);
  assert.equal(readUploadRecovery(store, "account-b"), null);
  assert.doesNotMatch(
    [...store.data.values()][0],
    /Private title|Private description|image bytes/,
  );
  clearUploadRecovery(store, "account-a");
  assert.equal(readUploadRecovery(store, "account-a"), null);
});
test("invalid recovery records fail closed", () => {
  const store = storage();
  store.setItem("granula:image-upload-recovery:v1:user", "not json");
  assert.throws(() => readUploadRecovery(store, "user"));
});
test("conflict review permits unrelated changes but rejects same-field changes", () => {
  const before = structuredClone(content);
  const latest = structuredClone(content);
  const id = before.sections[0].id;
  const priceIntent = { kind: "update", id, body: { price_minor: 1500 } };
  latest.title = "Another title";
  assert.equal(canReapplyIntent(priceIntent, before, latest), true);
  latest.sections[0].price_minor = 2000;
  assert.equal(canReapplyIntent(priceIntent, before, latest), false);
  const metadataIntent = {
    kind: "metadata",
    body: { description: "New description" },
  };
  assert.equal(canReapplyIntent(metadataIntent, before, latest), true);
  latest.description = "Changed elsewhere";
  assert.equal(canReapplyIntent(metadataIntent, before, latest), false);
});
test("conflict review rejects removed regions, overlap and frozen membership", () => {
  const before = structuredClone(content);
  const latest = structuredClone(content);
  const id = before.sections[0].id;
  const move = {
    kind: "update",
    id,
    body: {
      selection: {
        kind: "image_region",
        rect: { x: 500, y: 100, width: 100, height: 100 },
      },
    },
  };
  assert.equal(canReapplyIntent(move, before, latest), false);
  latest.sections = latest.sections.filter((item) => item.id !== id);
  assert.equal(canReapplyIntent({ kind: "delete", id }, before, latest), false);
  latest.status = "unpublished";
  latest.first_published_at = "2026-01-01T00:00:00Z";
  assert.equal(
    canReapplyIntent(
      {
        kind: "create",
        body: { selection: before.sections[0].selection, price_minor: null },
      },
      before,
      latest,
    ),
    false,
  );
});
