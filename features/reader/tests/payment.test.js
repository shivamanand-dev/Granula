import test from "node:test";
import assert from "node:assert/strict";
import { setCsrfToken } from "../../../lib/api/csrf.js";
import { preparePurchase, readPurchaseIntent, validatePurchaseCheckout, verifyPayment, getPaymentTransaction, finishPurchase, releaseDismissedPurchase } from "../services/payment.service.js";

const userId = "11111111-1111-4111-8111-111111111111";
const contentId = "22222222-2222-4222-8222-222222222222";
const sectionId = "33333333-3333-4333-8333-333333333333";
const transactionId = "44444444-4444-4444-8444-444444444444";
const key = "55555555-5555-4555-8555-555555555555";
const config = { payment_ready: true, payment_mode: "test", payment_key_id: "rzp_test_ABC123" };
const checkout = { key_id: config.payment_key_id, order_id: "order_ABC123", amount_minor: 500, currency: "INR", mode: "test" };
const transaction = { id: transactionId, section_id: sectionId, content_id: contentId, amount_minor: 500, currency: "INR", status: "pending", gateway_order_id: checkout.order_id, mode: "test" };
const lock = async (_name, fn) => fn();
const makeStorage = () => { const values = new Map(); return { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) }; };
const json = (body, auth = true, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...(auth ? { "X-Auth-Context": "ctx" } : {}) } });

for (const kind of ["text", "image_region"]) test(`${kind} purchase requires confirmed entitlement before resolving a settled transaction`, async () => {
  const original = globalThis.fetch; const storage = makeStorage(); const calls = []; let entitled = false; let phase = "pending";
  setCsrfToken("csrf");
  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/auth/me")) return json({ id: userId, email: "test@example.test", display_name: "Reader" });
      if (url.endsWith("/access")) return json({ section_id: sectionId, content_id: contentId, kind, status: entitled ? "purchased" : "locked", content_url: entitled ? `/api/v1/sections/${sectionId}/content/` : null });
      if (url.endsWith("/config")) return json(config, false);
      if (url.endsWith("/payments/orders")) return json({ kind: "checkout", transaction, checkout });
      if (url.endsWith("/verify")) return json({ ...transaction, status: "verifying" });
      if (url.endsWith(transactionId)) return json({ ...transaction, status: phase });
      throw new Error(`Unexpected request: ${url}`);
    };
    const args = { userId, contentId, context: "ctx", section: { id: sectionId, kind, price_minor: 500 }, key, storage, withLock: lock };
    const prepared = await preparePurchase(args);
    const order = calls.find((item) => item.url.endsWith("/payments/orders"));
    assert.deepEqual(JSON.parse(order.options.body), { section_id: sectionId, expected_price_minor: 500, currency: "INR" });
    assert.equal(order.options.headers.get("Idempotency-Key"), key); assert.equal(order.options.headers.get("X-CSRFToken"), "csrf");
    await assert.rejects(preparePurchase(args), { code: "PAYMENT_PENDING" });
    assert.equal(calls.filter((item) => item.url.endsWith("/payments/orders")).length, 1);
    const callback = { razorpay_order_id: checkout.order_id, razorpay_payment_id: "pay_ABC123", razorpay_signature: "a".repeat(64) };
    assert.equal((await verifyPayment(prepared.intent, callback, { context: "ctx" })).status, "verifying");
    phase = "succeeded"; const settled = await getPaymentTransaction(prepared.intent, { context: "ctx" });
    await assert.rejects(finishPurchase({ storage, userId, context: "ctx", intent: prepared.intent, transaction: settled, withLock: lock }), { code: "PAYMENT_PENDING" });
    assert.ok(readPurchaseIntent(storage, userId, sectionId));
    entitled = true; await finishPurchase({ storage, userId, context: "ctx", intent: prepared.intent, transaction: settled, withLock: lock });
    assert.equal(readPurchaseIntent(storage, userId, sectionId), null);
    const before = calls.length; assert.equal((await preparePurchase(args)).kind, "access_granted");
    assert.ok(!calls.slice(before).some((item) => item.url.endsWith("/payments/orders")));
  } finally { globalThis.fetch = original; setCsrfToken(null); }
});

test("purchase checkout rejects wrong mode, account, amount, section and order", () => {
  const intent = { contentId, sectionId, priceMinor: 500, id: transactionId };
  const data = { kind: "checkout", transaction, checkout };
  assert.equal(validatePurchaseCheckout(data, config, intent).order_id, checkout.order_id);
  for (const altered of [{ ...checkout, mode: "mock" }, { ...checkout, key_id: "rzp_live_bad" }, { ...checkout, amount_minor: 600 }, { ...checkout, order_id: "order_OTHER" }]) assert.throws(() => validatePurchaseCheckout({ ...data, checkout: altered }, config, intent));
  assert.throws(() => validatePurchaseCheckout({ ...data, transaction: { ...transaction, section_id: contentId } }, config, intent));
  assert.throws(() => validatePurchaseCheckout(data, { ...config, payment_ready: false }, intent));
});

test("price changes require fresh confirmation and uncertain creation retains the original key", async () => {
  const original = globalThis.fetch; const storage = makeStorage(); let mode = "price"; let posts = 0;
  setCsrfToken("csrf");
  try {
    globalThis.fetch = async (url, options) => {
      if (url.endsWith("/auth/me")) return json({ id: userId, email: "test@example.test", display_name: "Reader" });
      if (url.endsWith("/access")) return json({ section_id: sectionId, content_id: contentId, kind: "text", status: "locked", content_url: null });
      if (url.endsWith("/config")) return json(config, false);
      if (url.endsWith("/payments/orders")) { posts++; assert.equal(options.headers.get("Idempotency-Key"), key); if (mode === "price") return json({ error: { code: "PRICE_CHANGED", message: "Price changed" } }, true, 409); if (mode === "lost") throw new Error("lost"); return json({ kind: "pending", transaction }); }
      throw new Error("unexpected");
    };
    const args = { userId, contentId, context: "ctx", section: { id: sectionId, kind: "text", price_minor: 500 }, key, storage, withLock: lock };
    await assert.rejects(preparePurchase(args), { code: "PRICE_CHANGED" }); assert.equal(readPurchaseIntent(storage, userId, sectionId), null);
    mode = "lost"; await assert.rejects(preparePurchase(args)); assert.equal(readPurchaseIntent(storage, userId, sectionId).key, key);
    mode = "pending"; const resumed = await preparePurchase({ ...args, key: "66666666-6666-4666-8666-666666666666" });
    assert.equal(resumed.intent.key, key); assert.equal(resumed.intent.id, transactionId); assert.equal(posts, 3);
    assert.equal(await finishPurchase({ storage, userId, context: "ctx", intent: resumed.intent, transaction: { ...transaction, status: "review_required" }, withLock: lock }), false);
  } finally { globalThis.fetch = original; setCsrfToken(null); }
});

test("test readiness and current account are checked before creating an order", async () => {
  const original = globalThis.fetch; const storage = makeStorage(); let posts = 0; let switched = false;
  setCsrfToken("csrf");
  try {
    globalThis.fetch = async (url, options) => {
      if (url.endsWith("/auth/me")) return json({ id: switched ? contentId : userId, email: "test@example.test", display_name: "Reader" });
      if (url.endsWith("/access")) return json({ section_id: sectionId, content_id: contentId, kind: "text", status: "locked", content_url: null });
      if (url.endsWith("/config")) return json({ ...config, payment_mode: "live" }, false);
      if (options.method === "POST") posts++;
      throw new Error("unexpected request");
    };
    const args = { userId, contentId, context: "ctx", section: { id: sectionId, kind: "text", price_minor: 500 }, key, storage, withLock: lock };
    await assert.rejects(preparePurchase(args), { code: "PAYMENTS_UNAVAILABLE" });
    switched = true; await assert.rejects(preparePurchase(args), { code: "AUTH_CONTEXT_CHANGED" });
    assert.equal(posts, 0); assert.equal(readPurchaseIntent(storage, userId, sectionId), null);
  } finally { globalThis.fetch = original; setCsrfToken(null); }
});

test("dismissed checkout can only resume the same pending order after an explicit action", async () => {
  const original = globalThis.fetch; const storage = makeStorage(); let posts = 0;
  setCsrfToken("csrf");
  try {
    globalThis.fetch = async (url, options) => {
      if (url.endsWith("/auth/me")) return json({ id: userId, email: "test@example.test", display_name: "Reader" });
      if (url.endsWith("/access")) return json({ section_id: sectionId, content_id: contentId, kind: "text", status: "locked", content_url: null });
      if (url.endsWith("/config")) return json(config, false);
      if (url.endsWith(transactionId)) return json(transaction);
      if (url.endsWith("/payments/orders")) { posts++; assert.equal(options.headers.get("Idempotency-Key"), key); return json({ kind: "checkout", transaction, checkout }); }
      throw new Error("unexpected request");
    };
    const args = { userId, contentId, context: "ctx", section: { id: sectionId, kind: "text", price_minor: 500 }, key, storage, withLock: lock };
    const first = await preparePurchase(args); assert.equal(posts, 1);
    assert.equal(await releaseDismissedPurchase({ storage, intent: first.intent, context: "ctx", withLock: lock, mayResume: () => false }), null);
    const resumed = await releaseDismissedPurchase({ storage, intent: first.intent, context: "ctx", withLock: lock, mayResume: () => true });
    assert.equal(resumed.opened, false); assert.equal(posts, 1);
    const second = await preparePurchase({ ...args, key: "66666666-6666-4666-8666-666666666666" });
    assert.equal(second.intent.key, key); assert.equal(second.checkout.order_id, checkout.order_id); assert.equal(posts, 2);
  } finally { globalThis.fetch = original; setCsrfToken(null); }
});
