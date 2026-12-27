import { apiRequest } from "../../lib/api/client.js";
import { ApiError } from "../../lib/api/errors.js";

const integer = (value) => Number.isSafeInteger(value) && value >= 0;
function invalid() { throw new ApiError("The wallet response is invalid.", { code: "INVALID_RESPONSE" }); }
export function validateWallet(kind, data) {
  if (!data || typeof data !== "object") invalid();
  if (kind === "summary") {
    if (!["available_gc", "reserved_gc", "recovery_gc", "signup_gc", "earned_gc"].every((key) => integer(data[key])) || !Array.isArray(data.orders)) invalid();
  } else if (kind === "pricing") {
    if (!integer(data.coins_per_inr) || data.coins_per_inr === 0 || !integer(data.maximum_gc) || typeof data.billing !== "boolean" || typeof data.recharge_enabled !== "boolean" || !(data.rates === null || (Array.isArray(data.rates) && data.rates.every(integer)))) invalid();
  } else if (kind === "ledger") {
    if (!Array.isArray(data.items) || !data.items.every((item) => Number.isSafeInteger(item.id) && typeof item.kind === "string" && Number.isSafeInteger(item.gc) && typeof item.created === "string")) invalid();
  } else if (kind === "usage") {
    if (!Array.isArray(data.items) || !data.items.every((item) => typeof item.key === "string" && typeof item.source === "string" && integer(item.maximum_gc) && (item.charge_gc === null || integer(item.charge_gc)) && typeof item.started === "string" && typeof item.status === "string")) invalid();
  } else invalid();
  return data;
}
export async function getWallet(kind, { context, signal } = {}) {
  const paths = { summary: "/wallet", pricing: "/wallet/pricing", ledger: "/wallet/ledger", usage: "/wallet/usage" };
  if (!paths[kind] || !context) invalid();
  const response = await apiRequest(paths[kind], { signal });
  if (response.headers.get("X-Auth-Context") !== context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
  return validateWallet(kind, response.data);
}

export async function getUsageByKey(key, { context, signal } = {}) {
  if (!context || typeof key !== "string" || !/^[\x21-\x7e]{1,128}$/.test(key)) invalid();
  const response = await apiRequest("/wallet/usage", { signal, headers: { "X-Auth-Context": context, "X-Usage-Key": key } });
  if (response.headers.get("X-Auth-Context") !== context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
  const data = validateWallet("usage", response.data);
  if (data.items.length !== 1 || data.items[0].key !== key) invalid();
  const item = data.items[0];
  if (!["pending", "review", "settled"].includes(item.status) || (item.status === "settled" ? !integer(item.charge_gc) : item.charge_gc !== null) || !Number.isFinite(Date.parse(item.started)) || !(item.rates === null || (Array.isArray(item.rates) && item.rates.length === 4 && item.rates.every(integer))) || ![item.input, item.output, item.cached].every((value) => value === null || integer(value))) invalid();
  return item;
}
