import { apiRequest } from "../../../lib/api/client.js";
import { getCsrfToken } from "../../../lib/api/csrf.js";
import { getCurrentUser } from "../../../lib/api/auth.js";
import { ApiError } from "../../../lib/api/errors.js";
import { paymentTestReady } from "../../wallet/razorpay.js";
import { UUID, checkSectionAccess } from "./content.service.js";

const prefix = "granula:purchase:";
const statuses = ["creating", "pending", "verifying", "succeeded", "failed", "review_required"];
function invalid() { throw new ApiError("The payment response could not be verified.", { code: "INVALID_RESPONSE" }); }
function storageKey(userId, sectionId) { return `${prefix}${userId}:${sectionId}`; }
async function sessionCheck(userId, context) {
  const current = await getCurrentUser();
  if (current.user.id !== userId || current.context !== context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
}
async function call(path, { context, method = "GET", body, key, signal } = {}) {
  if (!context) throw new ApiError("Sign in to continue.", { code: "AUTH_CONTEXT_REQUIRED" });
  const headers = { "X-Auth-Context": context };
  if (method !== "GET") headers["X-CSRFToken"] = await getCsrfToken();
  if (key) headers["Idempotency-Key"] = key;
  const result = await apiRequest(path, { method, body, headers, signal, redirect: "error" });
  if (result.headers.get("X-Auth-Context") !== context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
  return result.data;
}
export function readPurchaseIntent(storage, userId, sectionId) {
  if (!UUID.test(userId || "") || !UUID.test(sectionId || "")) invalid();
  const raw = storage.getItem(storageKey(userId, sectionId));
  if (!raw) return null;
  let value; try { value = JSON.parse(raw); } catch { invalid(); }
  if (value.userId !== userId || value.sectionId !== sectionId || !UUID.test(value.contentId || "") || !UUID.test(value.key || "") || !["text", "image_region"].includes(value.kind) || !Number.isSafeInteger(value.priceMinor) || value.priceMinor < 1 || (value.id !== null && !UUID.test(value.id || "")) || typeof value.opened !== "boolean" || (value.opened && (!value.id || !/^order_[A-Za-z0-9]+$/.test(value.orderId || "")))) invalid();
  return value;
}
export function validateTransaction(value, intent) {
  if (!value || !UUID.test(value.id || "") || (intent.id && intent.id !== value.id) || value.section_id !== intent.sectionId || value.content_id !== intent.contentId || value.amount_minor !== intent.priceMinor || value.currency !== "INR" || value.mode !== "test" || !statuses.includes(value.status) || (intent.orderId && value.gateway_order_id !== intent.orderId) || !(value.gateway_order_id === null || (typeof value.gateway_order_id === "string" && /^order_[A-Za-z0-9]+$/.test(value.gateway_order_id)))) invalid();
  return value;
}
export function validatePurchaseCheckout(data, config, intent) {
  const tx = validateTransaction(data?.transaction, intent); const c = data?.checkout;
  if (data.kind !== "checkout" || tx.status !== "pending" || !paymentTestReady(config) || !c || c.mode !== "test" || c.key_id !== config.payment_key_id || c.currency !== "INR" || c.amount_minor !== intent.priceMinor || c.order_id !== tx.gateway_order_id || !/^order_[A-Za-z0-9]+$/.test(c.order_id || "")) invalid();
  return c;
}
export async function getPaymentTransaction(intent, { context, signal } = {}) {
  if (!UUID.test(intent?.id || "")) invalid();
  return validateTransaction(await call(`/payments/transactions/${intent.id}`, { context, signal }), intent);
}
export async function verifyPayment(intent, payload, { context } = {}) {
  if (!intent?.id || ![payload?.razorpay_order_id, payload?.razorpay_payment_id].every((v) => typeof v === "string" && v.length > 0 && v.length <= 100) || payload.razorpay_order_id !== intent.orderId || !/^[a-f0-9]{64}$/i.test(payload?.razorpay_signature || "")) invalid();
  await sessionCheck(intent.userId, context);
  return validateTransaction(await call(`/payments/transactions/${intent.id}/verify`, { method: "POST", context, body: { razorpay_order_id: payload.razorpay_order_id, razorpay_payment_id: payload.razorpay_payment_id, razorpay_signature: payload.razorpay_signature } }), intent);
}
// Only a confirmed dismissal and a still-payable original transaction permit
// explicit reuse of the same checkout intent. Unknown outcomes remain blocked.
export async function releaseDismissedPurchase({ storage, intent, context, withLock, mayResume }) {
  if (typeof withLock !== "function" || typeof mayResume !== "function") invalid();
  return withLock(`granula-purchase:${intent.userId}:${intent.sectionId}`, async () => {
    await sessionCheck(intent.userId, context);
    const current = readPurchaseIntent(storage, intent.userId, intent.sectionId);
    if (!current || current.key !== intent.key || current.id !== intent.id || !current.opened || !mayResume()) return null;
    const transaction = await getPaymentTransaction(current, { context });
    await sessionCheck(intent.userId, context);
    if (transaction.status !== "pending" || !mayResume()) return null;
    const resumed = { ...current, opened: false };
    storage.setItem(storageKey(intent.userId, intent.sectionId), JSON.stringify(resumed));
    return resumed;
  });
}
export async function preparePurchase({ userId, context, contentId, section, storage, withLock, key }) {
  if (!UUID.test(userId || "") || !UUID.test(contentId || "") || !UUID.test(section?.id || "") || !["text", "image_region"].includes(section.kind) || !Number.isSafeInteger(section.price_minor) || section.price_minor < 1 || typeof withLock !== "function") invalid();
  return withLock(`granula-purchase:${userId}:${section.id}`, async () => {
    await sessionCheck(userId, context);
    const access = await checkSectionAccess({ contentId, sectionId: section.id, kind: section.kind, context });
    if (access.status !== "locked") return { kind: "access_granted" };
    const config = (await apiRequest("/config", { redirect: "error" })).data;
    if (!paymentTestReady(config)) throw new ApiError("Test payments are unavailable.", { code: "PAYMENTS_UNAVAILABLE" });
    let intent = readPurchaseIntent(storage, userId, section.id);
    if (intent && (intent.contentId !== contentId || intent.kind !== section.kind || intent.priceMinor !== section.price_minor || intent.opened)) throw new ApiError("Review the existing payment before trying again.", { code: "PAYMENT_PENDING" });
    const fresh = !intent;
    if (!intent) {
      if (!UUID.test(key || "")) invalid();
      intent = { userId, contentId, sectionId: section.id, kind: section.kind, priceMinor: section.price_minor, key, id: null, opened: false };
      storage.setItem(storageKey(userId, section.id), JSON.stringify(intent));
    }
    let result;
    try { result = await call("/payments/orders", { method: "POST", context, key: intent.key, body: { section_id: section.id, expected_price_minor: intent.priceMinor, currency: "INR" } }); }
    catch (error) {
      if (fresh && error.code === "PRICE_CHANGED") storage.removeItem(storageKey(userId, section.id));
      throw error;
    }
    if (result?.kind === "access_granted") {
      if (result.access?.section_id !== section.id || result.access?.content_id !== contentId || result.access?.kind !== section.kind || !["owner", "purchased"].includes(result.access?.status)) invalid();
      if (fresh) storage.removeItem(storageKey(userId, section.id));
      return { kind: "access_granted" };
    }
    if (!["pending", "checkout"].includes(result?.kind)) invalid();
    const tx = validateTransaction(result.transaction, intent);
    if (result.kind === "pending" && !["creating", "pending", "verifying"].includes(tx.status)) invalid();
    intent = { ...intent, id: tx.id };
    storage.setItem(storageKey(userId, section.id), JSON.stringify(intent));
    if (result.kind === "pending") return { kind: "pending", intent, transaction: tx };
    const checkout = validatePurchaseCheckout(result, config, intent);
    await sessionCheck(userId, context);
    intent = { ...intent, opened: true, orderId: checkout.order_id };
    storage.setItem(storageKey(userId, section.id), JSON.stringify(intent));
    return { kind: "checkout", intent, transaction: tx, checkout };
  });
}
export async function finishPurchase({ storage, userId, context, intent, transaction, withLock }) {
  if (!["succeeded", "failed"].includes(transaction?.status) || typeof withLock !== "function") return false;
  return withLock(`granula-purchase:${userId}:${intent.sectionId}`, async () => {
    await sessionCheck(userId, context);
    const current = readPurchaseIntent(storage, userId, intent.sectionId);
    if (!current || current.key !== intent.key || current.id !== transaction.id) invalid();
    validateTransaction(transaction, current);
    if (transaction.status === "succeeded") {
      const access = await checkSectionAccess({ contentId: current.contentId, sectionId: current.sectionId, kind: current.kind, context });
      if (access.status !== "purchased" && access.status !== "owner") throw new ApiError("The entitlement is not confirmed yet.", { code: "PAYMENT_PENDING" });
    }
    await sessionCheck(userId, context);
    storage.removeItem(storageKey(userId, current.sectionId));
    if (typeof window !== "undefined") window.dispatchEvent(new Event("granula:purchase-refresh"));
    return true;
  });
}
