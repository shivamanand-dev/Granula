import { apiRequest } from "../../../lib/api/client.js";
import { getCsrfToken } from "../../../lib/api/csrf.js";
import { ApiError } from "../../../lib/api/errors.js";
import { UUID } from "./content.service.js";

// Deployment readiness and explicit payment authorization have not been established.
// This gate is intentionally not controlled by a browser environment variable.
export const PAYMENT_EXECUTION_ENABLED = false;
function gate() {
  if (!PAYMENT_EXECUTION_ENABLED)
    throw new ApiError("Purchasing is currently unavailable.", {
      code: "PAYMENTS_UNAVAILABLE",
    });
}
function transactionId(value) {
  if (!UUID.test(value || "")) throw new ApiError("Invalid transaction.");
  return value;
}
async function write(path, body, { context, signal, key } = {}) {
  gate();
  if (!context) throw new ApiError("Sign in before purchasing.");
  const headers = {
    "X-CSRFToken": await getCsrfToken(),
    "X-Auth-Context": context,
  };
  if (key) headers["Idempotency-Key"] = key;
  const result = await apiRequest(path, {
    method: "POST",
    headers,
    body,
    signal,
  });
  if (result.headers.get("X-Auth-Context") !== context)
    throw new ApiError("Your session changed.");
  return result.data;
}
export function createOrder({ sectionId, priceMinor, context, key, signal }) {
  gate();
  if (
    !UUID.test(sectionId || "") ||
    !Number.isSafeInteger(priceMinor) ||
    priceMinor <= 0 ||
    !/^[A-Za-z0-9._:-]{16,128}$/.test(key || "")
  )
    throw new ApiError("Invalid purchase request.");
  return write(
    "/payments/orders",
    {
      section_id: sectionId,
      expected_price_minor: priceMinor,
      currency: "INR",
    },
    { context, key, signal },
  );
}
export function verifyPayment(id, payload, options) {
  gate();
  transactionId(id);
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
    payload || {};
  if (
    ![razorpay_order_id, razorpay_payment_id, razorpay_signature].every(
      (value) => typeof value === "string" && value,
    )
  )
    throw new ApiError("Invalid payment verification.");
  return write(
    `/payments/transactions/${id}/verify`,
    { razorpay_order_id, razorpay_payment_id, razorpay_signature },
    options,
  );
}
export async function getPaymentTransaction(id, { context, signal } = {}) {
  gate();
  transactionId(id);
  const result = await apiRequest(`/payments/transactions/${id}`, { signal });
  if (
    !context ||
    result.headers.get("X-Auth-Context") !== context ||
    result.data?.id !== id
  )
    throw new ApiError("Your session changed.");
  return result.data;
}
