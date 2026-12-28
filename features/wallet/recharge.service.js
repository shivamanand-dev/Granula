import { apiRequest } from "../../lib/api/client.js";
import { getCsrfToken } from "../../lib/api/csrf.js";
import { getCurrentUser } from "../../lib/api/auth.js";
import { getWallet } from "./wallet.service.js";
import { ApiError } from "../../lib/api/errors.js";
import { paymentTestReady } from "./razorpay.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const prefix = "granula:recharge:";
const statuses = ["creating", "pending", "verifying", "succeeded", "failed", "review_required"];
const invalid = () => { throw new ApiError("The recharge response could not be verified.", { code: "INVALID_RESPONSE" }); };
export function rechargeAmount(value) {
  if (!/^[0-9]+$/.test(String(value))) return null;
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount >= 1 && amount <= 10000 ? amount : null;
}
export function rechargeReady(config, pricing) {
  return paymentTestReady(config) && pricing?.recharge_enabled === true && Number.isSafeInteger(pricing.coins_per_inr) && pricing.coins_per_inr > 0;
}
export function validateRecharge(data, { amount, id } = {}) {
  if (!data || !uuid.test(data.id || "") || (id && data.id !== id) || !statuses.includes(data.status) || !Number.isSafeInteger(data.amount_minor) || data.amount_minor < 100 || data.amount_minor > 1000000 || (amount && data.amount_minor !== amount * 100) || !Number.isSafeInteger(data.rate) || data.rate <= 0 || !Number.isSafeInteger(data.expected_gc) || data.expected_gc < 0 || typeof data.created !== "string" || !Number.isFinite(Date.parse(data.created))) invalid();
  return data;
}
export function validateRechargeCheckout(recharge, config, amount) {
  validateRecharge(recharge, { amount });
  const c = recharge.checkout;
  if (!rechargeReady(config, { recharge_enabled: true, coins_per_inr: 1 }) || !c || c.mode !== "test" || c.key_id !== config.payment_key_id || c.currency !== "INR" || c.amount_minor !== amount * 100 || typeof c.order_id !== "string" || !/^order_[A-Za-z0-9]+$/.test(c.order_id)) invalid();
  return c;
}
export function readRechargeIntent(storage, userId) {
  if (!uuid.test(userId || "")) invalid();
  const raw = storage.getItem(prefix + userId);
  if (!raw) return null;
  let intent; try { intent = JSON.parse(raw); } catch { invalid(); }
  if (intent.userId !== userId || !uuid.test(intent.key || "") || rechargeAmount(intent.amount) !== intent.amount || (intent.id !== null && !uuid.test(intent.id || "")) || typeof intent.opened !== "boolean" || (intent.opened && (!intent.id || !/^order_[A-Za-z0-9]+$/.test(intent.orderId || "")))) invalid();
  return intent;
}
async function checkSession(userId, context) {
  const session = await getCurrentUser();
  if (session.user.id !== userId || session.context !== context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
}
async function call(path, { context, method = "GET", body, key, signal } = {}) {
  if (!context) throw new ApiError("Sign in to continue.");
  const headers = { "X-Auth-Context": context };
  if (method !== "GET") headers["X-CSRFToken"] = await getCsrfToken();
  if (key) headers["Idempotency-Key"] = key;
  const response = await apiRequest(path, { method, body, headers, signal, redirect: "error" });
  if (response.headers.get("X-Auth-Context") !== context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
  return response.data;
}
export async function getRecharge(id, { context, signal } = {}) {
  if (!uuid.test(id || "")) invalid();
  return validateRecharge(await call(`/wallet/recharges/${id}`, { context, signal }), { id });
}
export async function verifyRecharge(intent, payload, context) {
  if (!intent?.id || ![payload?.razorpay_order_id, payload?.razorpay_payment_id].every((v) => typeof v === "string" && v.length > 0 && v.length <= 100) || !/^[a-f0-9]{64}$/i.test(payload?.razorpay_signature || "") || payload.razorpay_order_id !== intent.orderId) invalid();
  await checkSession(intent.userId, context);
  return validateRecharge(await call(`/wallet/recharges/${intent.id}/verify`, { context, method: "POST", body: { razorpay_order_id: payload.razorpay_order_id, razorpay_payment_id: payload.razorpay_payment_id, razorpay_signature: payload.razorpay_signature } }), { id: intent.id, amount: intent.amount });
}
// This lock covers intent persistence, order creation and marking checkout as opened.
export async function prepareRecharge({ userId, context, amount, storage, withLock, key, expectedRate }) {
  if (!uuid.test(userId || "") || rechargeAmount(amount) !== amount || typeof withLock !== "function") throw new ApiError("Safe recharge coordination is unavailable.");
  return withLock(`granula-recharge:${userId}`, async () => {
    await checkSession(userId, context);
    const [configResponse, pricing] = await Promise.all([apiRequest("/config"), getWallet("pricing", { context })]);
    if (!rechargeReady(configResponse.data, pricing)) throw new ApiError("Test recharge is currently unavailable.", { code: "PAYMENTS_UNAVAILABLE" });
    if (pricing.coins_per_inr !== expectedRate) throw new ApiError("The conversion rate changed. Close this dialog and refresh your wallet before confirming.", { code: "PRICING_CHANGED" });
    let intent = readRechargeIntent(storage, userId);
    if (intent && (intent.amount !== amount || intent.opened)) throw new ApiError("Review the existing recharge before starting another.", { code: "PAYMENT_PENDING" });
    if (!intent) {
      if (!uuid.test(key || "")) invalid();
      intent = { userId, amount, key, id: null, opened: false };
      storage.setItem(prefix + userId, JSON.stringify(intent));
    }
    const result = validateRecharge(await call("/wallet/recharges", { context, method: "POST", body: { inr: intent.amount }, key: intent.key }), { amount: intent.amount, ...(intent.id ? { id: intent.id } : {}) });
    intent = { ...intent, id: result.id };
    storage.setItem(prefix + userId, JSON.stringify(intent));
    if (!result.checkout || !["creating", "pending"].includes(result.status)) return { intent, result, checkout: null };
    const checkout = validateRechargeCheckout(result, configResponse.data, intent.amount);
    await checkSession(userId, context);
    intent = { ...intent, opened: true, orderId: checkout.order_id };
    storage.setItem(prefix + userId, JSON.stringify(intent));
    return { intent, result, checkout };
  });
}
export async function finishRecharge({ storage, userId, context, intent, result, withLock }) {
  if (!["succeeded", "failed"].includes(result?.status) || typeof withLock !== "function") return false;
  return withLock(`granula-recharge:${userId}`, async () => {
    await checkSession(userId, context);
    const current = readRechargeIntent(storage, userId);
    if (!current || current.key !== intent.key || current.id !== result.id) invalid();
    validateRecharge(result, { id: current.id, amount: current.amount });
    await Promise.all(["summary", "ledger", "usage"].map((kind) => getWallet(kind, { context })));
    await checkSession(userId, context);
    storage.removeItem(prefix + userId);
    if (typeof window !== "undefined") window.dispatchEvent(new Event("granula:wallet-refresh"));
    return true;
  });
}
