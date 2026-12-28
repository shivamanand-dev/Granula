import test from "node:test";
import assert from "node:assert/strict";
import { setCsrfToken } from "../../lib/api/csrf.js";
import { rechargeAmount, rechargeReady, validateRechargeCheckout, prepareRecharge, readRechargeIntent, verifyRecharge, getRecharge, finishRecharge } from "./recharge.service.js";

const userId = "11111111-1111-4111-8111-111111111111";
const key = "22222222-2222-4222-8222-222222222222";
const id = "33333333-3333-4333-8333-333333333333";
const config = { payment_ready: true, payment_mode: "test", payment_key_id: "rzp_test_ABC123" };
const pricing = { coins_per_inr: 7, recharge_enabled: true, billing: true, maximum_gc: 10, rates: null };
const result = { id, status: "pending", amount_minor: 5000, rate: 7, expected_gc: 350, created: "2026-12-28T12:00:00Z", checkout: { mode: "test", key_id: "rzp_test_ABC123", currency: "INR", amount_minor: 5000, order_id: "order_ABC123" } };
const makeStorage = () => { const data = new Map(); return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) }; };
const lock = async (_name, fn) => fn();
const response = (data, context = true) => new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json", ...(context ? { "X-Auth-Context": "ctx" } : {}) } });

test("recharge accepts whole INR only and requires test mode with live pricing", () => {
  for (const input of ["0", "10001", "1.5", "-1", "1e2", ""]) assert.equal(rechargeAmount(input), null);
  assert.equal(rechargeAmount("1"), 1); assert.equal(rechargeAmount("10000"), 10000);
  assert.equal(rechargeReady(config, pricing), true);
  for (const item of [{ ...config, payment_mode: "live" }, { ...config, payment_ready: false }, { ...config, payment_key_id: "rzp_live_abc" }]) assert.equal(rechargeReady(item, pricing), false);
  assert.equal(rechargeReady(config, { ...pricing, recharge_enabled: false }), false);
  assert.equal(validateRechargeCheckout(result, config, 50).amount_minor, 5000);
  for (const checkout of [{ ...result.checkout, amount_minor: 4999 }, { ...result.checkout, key_id: "rzp_test_other" }, { ...result.checkout, currency: "USD" }, { ...result.checkout, mode: "live" }]) assert.throws(() => validateRechargeCheckout({ ...result, checkout }, config, 50));
});

test("recharge order uses one account-scoped key, verifies callback, and refreshes only on confirmed settlement", async () => {
  const original = globalThis.fetch; const storage = makeStorage(); const calls = [];
  setCsrfToken("csrf");
  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/auth/me")) return response({ id: userId, email: "test@example.test", display_name: "Test" });
      if (url.endsWith("/config")) return response(config, false);
      if (url.endsWith("/wallet/pricing")) return response(pricing);
      if (url.endsWith("/wallet/recharges") && options.method === "POST") return response(result);
      if (url.endsWith("/verify")) return response({ ...result, status: "verifying", checkout: undefined });
      if (url.endsWith(`/recharges/${id}`)) return response({ ...result, status: "succeeded", checkout: undefined });
      if (url.endsWith("/wallet")) return response({ available_gc: 350, reserved_gc: 0, recovery_gc: 0, signup_gc: 0, earned_gc: 0, orders: [] });
      if (url.endsWith("/wallet/ledger") || url.endsWith("/wallet/usage")) return response({ items: [] });
      throw new Error(`unexpected ${url}`);
    };
    const args = { userId, context: "ctx", amount: 50, expectedRate: 7, storage, withLock: lock, key };
    const prepared = await prepareRecharge(args);
    const create = calls.find((c) => c.url.endsWith("/wallet/recharges"));
    assert.equal(create.options.headers.get("Idempotency-Key"), key); assert.equal(create.options.headers.get("X-CSRFToken"), "csrf"); assert.deepEqual(JSON.parse(create.options.body), { inr: 50 });
    assert.equal(readRechargeIntent(storage, userId).opened, true);
    await assert.rejects(prepareRecharge(args), { code: "PAYMENT_PENDING" });
    assert.equal(calls.filter((c) => c.url.endsWith("/wallet/recharges")).length, 1);
    const payload = { razorpay_order_id: "order_ABC123", razorpay_payment_id: "pay_ABC123", razorpay_signature: "a".repeat(64) };
    await assert.rejects(verifyRecharge(prepared.intent, { ...payload, razorpay_order_id: "order_other" }, "ctx"));
    const verified = await verifyRecharge(prepared.intent, payload, "ctx"); assert.equal(verified.status, "verifying");
    assert.ok(readRechargeIntent(storage, userId));
    const settled = await getRecharge(id, { context: "ctx" });
    await finishRecharge({ storage, userId, context: "ctx", intent: prepared.intent, result: settled, withLock: lock });
    assert.equal(readRechargeIntent(storage, userId), null);
    assert.ok(calls.some((c) => c.url.endsWith("/wallet/ledger")));
  } finally { globalThis.fetch = original; setCsrfToken(null); }
});

test("uncertain creation retains the original key and never creates a different order", async () => {
  const original = globalThis.fetch; const storage = makeStorage(); let posts = 0;
  setCsrfToken("csrf");
  try {
    globalThis.fetch = async (url, options) => {
      if (url.endsWith("/auth/me")) return response({ id: userId, email: "test@example.test", display_name: "Test" });
      if (url.endsWith("/config")) return response(config, false);
      if (url.endsWith("/wallet/pricing")) return response(pricing);
      if (url.endsWith("/wallet/recharges")) { posts++; assert.equal(options.headers.get("Idempotency-Key"), key); if (posts === 1) throw new Error("connection lost"); return response({ ...result, checkout: undefined }); }
      throw new Error("unexpected");
    };
    const args = { userId, context: "ctx", amount: 50, expectedRate: 7, storage, withLock: lock, key };
    await assert.rejects(prepareRecharge(args)); assert.equal(readRechargeIntent(storage, userId).key, key);
    await assert.rejects(prepareRecharge({ ...args, amount: 100 }), { code: "PAYMENT_PENDING" });
    const recovered = await prepareRecharge({ ...args, key: "44444444-4444-4444-8444-444444444444" });
    assert.equal(recovered.intent.key, key); assert.equal(recovered.intent.id, id); assert.equal(posts, 2);
  } finally { globalThis.fetch = original; setCsrfToken(null); }
});

test("pending and review payments retain the intent and another account cannot complete it", async () => {
  const original = globalThis.fetch; const storage = makeStorage();
  setCsrfToken("csrf");
  try {
    globalThis.fetch = async (url) => {
      if (url.endsWith("/auth/me")) return response({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", email: "other@example.test", display_name: "Other" });
      throw new Error("unexpected request");
    };
    const intent = { userId, key, amount: 50, id, opened: true, orderId: "order_ABC123" };
    storage.setItem(`granula:recharge:${userId}`, JSON.stringify(intent));
    for (const status of ["pending", "review_required"]) {
      assert.equal(await finishRecharge({ storage, userId, context: "ctx", intent, result: { ...result, status }, withLock: lock }), false);
      assert.ok(readRechargeIntent(storage, userId));
    }
    await assert.rejects(finishRecharge({ storage, userId, context: "ctx", intent, result: { ...result, status: "succeeded" }, withLock: lock }), { code: "AUTH_CONTEXT_CHANGED" });
    assert.ok(readRechargeIntent(storage, userId));
    assert.equal(readRechargeIntent(storage, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"), null);
  } finally { globalThis.fetch = original; setCsrfToken(null); }
});

test("changed pricing blocks order creation and confirmed failure refreshes wallet before release", async () => {
  const original = globalThis.fetch; const storage = makeStorage(); let posts = 0; let refreshes = 0;
  setCsrfToken("csrf");
  try {
    globalThis.fetch = async (url, options) => {
      if (url.endsWith("/auth/me")) return response({ id: userId, email: "test@example.test", display_name: "Test" });
      if (url.endsWith("/config")) return response(config, false);
      if (url.endsWith("/wallet/pricing")) return response(pricing);
      if (options.method === "POST") { posts++; throw new Error("unexpected write"); }
      if (url.endsWith("/wallet")) { refreshes++; return response({ available_gc: 0, reserved_gc: 0, recovery_gc: 0, signup_gc: 0, earned_gc: 0, orders: [] }); }
      if (url.endsWith("/wallet/ledger") || url.endsWith("/wallet/usage")) { refreshes++; return response({ items: [] }); }
      throw new Error("unexpected request");
    };
    await assert.rejects(prepareRecharge({ userId, context: "ctx", amount: 50, expectedRate: 8, storage, withLock: lock, key }), { code: "PRICING_CHANGED" });
    assert.equal(posts, 0); assert.equal(readRechargeIntent(storage, userId), null);
    const intent = { userId, key, amount: 50, id, opened: true, orderId: "order_ABC123" };
    storage.setItem(`granula:recharge:${userId}`, JSON.stringify(intent));
    await finishRecharge({ storage, userId, context: "ctx", intent, result: { ...result, status: "failed" }, withLock: lock });
    assert.equal(refreshes, 3); assert.equal(readRechargeIntent(storage, userId), null);
  } finally { globalThis.fetch = original; setCsrfToken(null); }
});
