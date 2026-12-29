import test from "node:test";
import assert from "node:assert/strict";
import { beginLoading, subscribeLoading } from "./loadingProgress.js";
import { apiRequest } from "./api/client.js";

test("loading remains active for overlapping operations and ends only once", () => {
  const original = globalThis.window; globalThis.window = {};
  const values = []; const unsubscribe = subscribeLoading((count) => values.push(count));
  try {
    const first = beginLoading(); const second = beginLoading();
    first(); first(); second();
    assert.deepEqual(values, [0, 1, 2, 1, 0]);
  } finally { unsubscribe(); if (original === undefined) delete globalThis.window; else globalThis.window = original; }
});

test("API failures release their loading state", async () => {
  const originalWindow = globalThis.window; const originalFetch = globalThis.fetch;
  globalThis.window = {}; globalThis.fetch = async () => { throw new Error("offline"); };
  const values = []; const unsubscribe = subscribeLoading((count) => values.push(count));
  try {
    await assert.rejects(apiRequest("/config"), { code: "NETWORK_ERROR" });
    assert.deepEqual(values, [0, 1, 0]);
  } finally {
    unsubscribe(); globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window; else globalThis.window = originalWindow;
  }
});
