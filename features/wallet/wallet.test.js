import test from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { validateWallet, getWallet } from "./wallet.service.js";
import { createAnalysisIntent, buildSharedAnalysisRequest, analyzeContent } from "./ai.service.js";
const id = "00000000-0000-4000-8000-000000000001";
// Load the production source with an extra test-only export; requests remain mocked.
async function fixtureTransport() {
  const url = new URL("./ai.service.js", import.meta.url);
  let source = await readFile(url, "utf8");
  source = source.replace(/from "(\.{1,2}\/[^"]+)"/g, (_match, path) => `from "${new URL(path, url).href}"`);
  source += "\nexport { dispatchAnalysisWithTransport };\n";
  return (await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`)).dispatchAnalysisWithTransport;
}
test("wallet validates amounts and rejects malformed history", () => {
  assert.equal(validateWallet("summary", { available_gc: 4, reserved_gc: 2, recovery_gc: 0, signup_gc: 1, earned_gc: 0, orders: [] }).available_gc, 4);
  assert.throws(() => validateWallet("summary", { available_gc: -1 }));
  assert.throws(() => validateWallet("ledger", { items: [{ id: 1, gc: "4" }] }));
});
test("wallet refuses responses from another session", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ available_gc: 4, reserved_gc: 0, recovery_gc: 0, signup_gc: 0, earned_gc: 0, orders: [] }), { headers: { "Content-Type": "application/json", "X-Auth-Context": "other" } });
  try { await assert.rejects(getWallet("summary", { context: "current" }), { code: "AUTH_CONTEXT_CHANGED" }); } finally { globalThis.fetch = original; }
});
test("analysis intent uses one key and bodyless revision-pinned request while execution is gated", async () => {
  const intent = createAnalysisIntent({ contentId: id, userId: id, context: "session", revision: 3 }, () => id);
  const request = buildSharedAnalysisRequest(intent, "csrf");
  assert.equal(request.options.headers["Idempotency-Key"], id);
  assert.equal(request.options.headers["X-Expected-Revision"], "3");
  assert.equal(Object.hasOwn(request.options, "body"), false);
  await assert.rejects(analyzeContent(intent), { code: "AI_DISABLED" });
});


test("both blog and image analysis validate outcomes and confirmed revision", async () => {
  const { validateSharedAnalysis } = await import("./ai.service.js");
  const limits = { min_price_minor: 100, max_price_minor: 100000, max_ai_recommendations: 10 };
  for (const content of [{ id, revision: 3, type: "blog", document: { blocks: [] }, sections: [] }, { id, revision: 3, type: "image", image: { width: 100, height: 100 }, sections: [] }]) {
    assert.equal(validateSharedAnalysis({ content_id: id, revision: 3, outcome: "insufficient_source", recommendations: [] }, content, limits).outcome, "insufficient_source");
    assert.throws(() => validateSharedAnalysis({ content_id: id, revision: 2, outcome: "empty", recommendations: [] }, content, limits));
  }
});

test("wallet pricing uses server amounts and rejects malformed values", () => {
  assert.equal(validateWallet("pricing", { coins_per_inr: 99, recharge_enabled: false, billing: true, maximum_gc: 12, rates: [1, 2, 3, 4] }).maximum_gc, 12);
  assert.throws(() => validateWallet("pricing", { coins_per_inr: 99, recharge_enabled: false, billing: true, maximum_gc: "12", rates: null }));
});

test("media paths accept slashless equivalents but reject changed origins and queries", async () => {
  const { matchesApiPath } = await import("../../lib/api/mediaPath.js");
  const expected = "/api/v1/studio/contents/id/preview-image/?revision=3";
  assert.equal(matchesApiPath("/api/v1/studio/contents/id/preview-image?revision=3", expected), true);
  assert.equal(matchesApiPath("/api/v1/studio/contents/id/preview-image?revision=4", expected), false);
  assert.equal(matchesApiPath("https://evil.test/api/v1/studio/contents/id/preview-image?revision=3", expected), false);
});
test("uncertain analysis is saved once and refreshes wallet resources without redispatch", async () => {
  const dispatchAnalysisWithTransport = await fixtureTransport();
  const { reconcileAnalysisIntent, analysisErrorMessage } = await import("./ai.service.js");
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const intent = createAnalysisIntent({ contentId: id, userId: id, context: "session", revision: 3 }, () => id);
  const refreshed = [];
  let calls = 0;
  const args = { intent, content: { id, revision: 3, creator: { id }, type: "blog" }, csrf: "token", storage, limits: {}, withLock: async (_name, action) => action(), verifySession: async () => ({ user: { id }, context: "session" }), request: async () => { calls++; throw new Error("timeout"); }, refresh: async (kind) => { refreshed.push(kind); } };
  await assert.rejects(dispatchAnalysisWithTransport(args));
  assert.deepEqual(refreshed.sort(), ["ledger", "summary", "usage"]);
  await assert.rejects(dispatchAnalysisWithTransport(args), { code: "AI_USAGE_PENDING" });
  assert.equal(calls, 1);
  const result = await reconcileAnalysisIntent(storage, id, "session", async () => ({ key: id, source: `${id}:3`, status: "pending" }));
  assert.equal(result.usage.status, "pending");
  assert.match(analysisErrorMessage({ code: "AI_UNAVAILABLE", details: [{ code: "AI_SETTLEMENT_PENDING" }] }), /settlement/i);
});

test("shared validator accepts supported image and text recommendations and rejects stale or overlapping sections", async () => {
  const { validateSharedAnalysis } = await import("./ai.service.js");
  const limits = { min_price_minor: 100, max_price_minor: 10000, max_ai_recommendations: 5 };
  const common = { id: "00000000-0000-4000-8000-000000000002", description: "Detail", score: 80, reason: "Useful", price_reason: "Value", currency: "INR", suggested_price_minor: 200 };
  const image = { id, revision: 1, type: "image", image: { width: 100, height: 100 }, sections: [] };
  const imageItem = { ...common, selection: { kind: "image_region", rect: { x: 1, y: 2, width: 20, height: 20 } } };
  assert.equal(validateSharedAnalysis({ content_id: id, revision: 1, outcome: "recommended", recommendations: [imageItem] }, image, limits).recommendations.length, 1);
  const document = { blocks: [{ id, kind: "paragraph", runs: [{ text: "One two three", marks: [] }] }] };
  const textItem = { ...common, selection: { kind: "text", range: { start: { block_id: id, offset_utf16: 0 }, end: { block_id: id, offset_utf16: 7 } } } };
  const blog = { id, revision: 1, type: "blog", document, sections: [] };
  assert.equal(validateSharedAnalysis({ content_id: id, revision: 1, outcome: "recommended", recommendations: [textItem] }, blog, limits).recommendations.length, 1);
  assert.throws(() => validateSharedAnalysis({ content_id: id, revision: 1, outcome: "recommended", recommendations: [textItem] }, { ...blog, sections: [{ selection: textItem.selection }] }, limits));
});

test("historical usage lookup validates key, context and settlement", async () => {
  const { getUsageByKey } = await import("./wallet.service.js");
  const original = globalThis.fetch;
  let item = { key: id, source: `${id}:3`, maximum_gc: 5, charge_gc: null, rates: null, input: null, output: null, cached: null, started: "2026-12-27T00:00:00Z", status: "pending" };
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.headers.get("X-Usage-Key"), id);
    assert.equal(options.headers.get("X-Auth-Context"), "session");
    return new Response(JSON.stringify({ items: [item] }), { headers: { "Content-Type": "application/json", "X-Auth-Context": "session" } });
  };
  try {
    assert.equal((await getUsageByKey(id, { context: "session" })).status, "pending");
    item = { ...item, status: "settled", charge_gc: 0 };
    assert.equal((await getUsageByKey(id, { context: "session" })).charge_gc, 0);
    item = { ...item, status: "review" };
    await assert.rejects(getUsageByKey(id, { context: "session" }));
    item = { ...item, status: "unknown", charge_gc: null };
    await assert.rejects(getUsageByKey(id, { context: "session" }));
  } finally { globalThis.fetch = original; }
});
test("AI transport refuses to dispatch without cross-tab locking", async () => {
  const dispatchAnalysisWithTransport = await fixtureTransport();
  let called = false;
  await assert.rejects(dispatchAnalysisWithTransport({ intent: { userId: id }, request: () => { called = true; } }), { code: "AI_LOCK_UNAVAILABLE" });
  assert.equal(called, false);
});

test("recovery polls pending and missing records with bounded delays and stops on review", async () => {
  const { pollAnalysisRecovery } = await import("./ai.service.js");
  let clock = 0, calls = 0; const delays = [], updates = [];
  await pollAnalysisRecovery({ signal: new AbortController().signal, now: () => clock, random: () => 0.5, sleep: async (ms) => { delays.push(ms); clock += ms; }, onUpdate: (value) => updates.push(value), lookup: async () => { calls++; if (calls === 1) throw Object.assign(new Error("missing"), { status: 404 }); return { usage: { status: calls === 3 ? "review" : "pending" } }; } });
  assert.deepEqual(delays, [2000, 4000]); assert.equal(calls, 3); assert.equal(updates.at(-1).result.usage.status, "review");
});
test("settled response-lost retirement archives original key and blocks reuse", async () => {
  const { storeAnalysisIntent, readAnalysisIntent, retireSettledAnalysis } = await import("./ai.service.js");
  const values = new Map(); const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const intent = createAnalysisIntent({ contentId: id, userId: id, context: "session", revision: 3 }, () => id);
  storeAnalysisIntent(storage, intent);
  const args = { storage, userId: id, context: "session", responseLost: true, withLock: async (_name, fn) => fn(), verifySession: async () => ({ user: { id }, context: "session" }), getUsage: async () => ({ key: id, source: `${id}:3`, status: "settled", charge_gc: 0 }), refresh: async () => ({}) };
  await assert.rejects(retireSettledAnalysis({ ...args, getUsage: async () => ({ key: id, source: `${id}:3`, status: "pending", charge_gc: null }) }));
  assert.ok(readAnalysisIntent(storage, id));
  await retireSettledAnalysis(args); assert.equal(readAnalysisIntent(storage, id), null);
  assert.throws(() => storeAnalysisIntent(storage, intent), { code: "AI_REQUEST_ALREADY_RECORDED" });
});

test("recovery polling stops when cancelled without further requests", async () => {
  const { pollAnalysisRecovery } = await import("./ai.service.js");
  const controller = new AbortController(); let calls = 0;
  await pollAnalysisRecovery({ signal: controller.signal, sleep: async () => controller.abort(), lookup: async () => { calls++; return { usage: { status: "pending" } }; } });
  assert.equal(calls, 1);
});

test("definitive initial insufficient-credits response retires only its original key", async () => {
  const dispatchAnalysisWithTransport = await fixtureTransport();
  const { readAnalysisIntent } = await import("./ai.service.js");
  const values = new Map(); const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const intent = createAnalysisIntent({ contentId: id, userId: id, context: "session", revision: 3 }, () => id);
  await assert.rejects(dispatchAnalysisWithTransport({ intent, storage, csrf: "csrf", content: { id, revision: 3, creator: { id } }, withLock: async (_name, fn) => fn(), verifySession: async () => ({ user: { id }, context: "session" }), request: async () => { throw Object.assign(new Error("insufficient"), { status: 402, code: "INSUFFICIENT_CREDITS" }); }, refresh: async () => ({}) }));
  assert.equal(readAnalysisIntent(storage, id), null);
});

test("handled recommendation response retires only after matching settlement", async () => {
  const { storeAnalysisIntent, readAnalysisIntent, retireSettledAnalysis } = await import("./ai.service.js");
  const values = new Map(); const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const intent = createAnalysisIntent({ contentId: id, userId: id, context: "session", revision: 3 }, () => id);
  storeAnalysisIntent(storage, intent);
  const args = { storage, userId: id, context: "session", responseHandled: true, withLock: async (_name, fn) => fn(), verifySession: async () => ({ user: { id }, context: "session" }), refresh: async () => ({}), getUsage: async () => ({ key: id, source: `${id}:3`, status: "pending", charge_gc: null }) };
  await assert.rejects(retireSettledAnalysis(args)); assert.ok(readAnalysisIntent(storage, id));
  await retireSettledAnalysis({ ...args, getUsage: async () => ({ key: id, source: `${id}:3`, status: "settled", charge_gc: 2 }) });
  assert.equal(readAnalysisIntent(storage, id), null); assert.throws(() => storeAnalysisIntent(storage, intent));
});

test("deployment activation requires all explicit attestations and valid server limits", async () => {
  const { deploymentAiEnabled, validAiLimits } = await import("./aiReadiness.js");
  assert.equal(deploymentAiEnabled(), false);
  assert.equal(deploymentAiEnabled({ enabled: true, ownerAuthorized: true, backendConfirmed: false }), false);
  assert.equal(deploymentAiEnabled({ enabled: true, ownerAuthorized: true, backendConfirmed: true, coordinationConfirmed: true }), true);
  assert.equal(validAiLimits({ currency: "INR", min_price_minor: 100, max_price_minor: 10000, max_ai_recommendations: 5 }), true);
  assert.equal(validAiLimits({ currency: "INR", min_price_minor: 100, max_price_minor: 10000 }), false);
});
test("isolated transport accepts image and blog responses without replay or local billing", async () => {
  const dispatchAnalysisWithTransport = await fixtureTransport();
  const limits = { min_price_minor: 100, max_price_minor: 10000, max_ai_recommendations: 5 };
  for (const type of ["image", "blog"]) {
    const values = new Map(), calls = [], storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
    const content = { id, revision: 3, creator: { id }, type, sections: [], ...(type === "image" ? { image: { width: 100, height: 100 } } : { document: { blocks: [] } }) };
    const intent = createAnalysisIntent({ contentId: id, userId: id, context: "session", revision: 3 }, () => id);
    const result = await dispatchAnalysisWithTransport({ intent, content, limits, csrf: "token", storage, withLock: async (_name, fn) => fn(), verifySession: async () => ({ user: { id }, context: "session" }), request: async (path, options) => { calls.push(path); assert.equal(Object.hasOwn(options, "body"), false); return { data: { content_id: id, revision: 3, outcome: "empty", recommendations: [] }, headers: new Headers({ "X-Auth-Context": "session", "X-Content-Revision": "3" }) }; }, refresh: async (kind) => calls.push(kind) });
    assert.equal(result.outcome, "empty"); assert.equal(calls.filter((entry) => entry.includes("ai-analysis")).length, 1); assert.deepEqual(calls.slice(1).sort(), ["ledger", "summary", "usage"]);
  }
});

test("account-wide lock prevents a concurrent second analysis from dispatching", async () => {
  const dispatchAnalysisWithTransport = await fixtureTransport();
  const values = new Map(); const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  let tail = Promise.resolve(), calls = 0, release;
  const wait = new Promise((resolve) => { release = resolve; });
  const withLock = (_name, action) => { const job = tail.then(action); tail = job.catch(() => {}); return job; };
  const common = { content: { id, revision: 3, creator: { id }, type: "blog", document: { blocks: [] }, sections: [] }, limits: { min_price_minor: 100, max_price_minor: 1000, max_ai_recommendations: 5 }, csrf: "token", storage, withLock, verifySession: async () => ({ user: { id }, context: "session" }), refresh: async () => ({}), request: async () => { calls++; await wait; throw new Error("unknown outcome"); } };
  const a = createAnalysisIntent({ contentId: id, userId: id, revision: 3, context: "session" }, () => id);
  const b = createAnalysisIntent({ contentId: id, userId: id, revision: 3, context: "session" }, () => "00000000-0000-4000-8000-000000000002");
  const first = dispatchAnalysisWithTransport({ ...common, intent: a });
  const second = dispatchAnalysisWithTransport({ ...common, intent: b });
  release(); await assert.rejects(first); await assert.rejects(second, { code: "AI_USAGE_PENDING" }); assert.equal(calls, 1);
});


test("production module exposes no ungated transport entry point", async () => {
  const service = await import("./ai.service.js");
  assert.equal("dispatchAnalysisWithTransport" in service, false);
  await assert.rejects(service.analyzeContent(), { code: "AI_DISABLED" });
});
