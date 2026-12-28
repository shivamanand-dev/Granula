import { deploymentAiEnabled, validAiLimits } from "./aiReadiness.js";
import { apiRequest } from "../../lib/api/client.js";
import { getCurrentUser } from "../../lib/api/auth.js";
import { getCsrfToken } from "../../lib/api/csrf.js";
import { getWallet, getUsageByKey } from "./wallet.service.js";
import { ApiError } from "../../lib/api/errors.js";
import { validateTextRange, rangesOverlap } from "../blog-editor/utils/blogDocument.js";
import { validateAnalysis as validateImageAnalysis } from "../image/utils/recommendationValidation.js";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function invalid() { throw new ApiError("Invalid AI analysis.", { code: "INVALID_RESPONSE" }); }
export function createAnalysisIntent({ contentId, revision, userId, context }, randomUUID = () => crypto.randomUUID()) {
  if (!uuid.test(contentId || "") || !uuid.test(userId || "") || !Number.isSafeInteger(revision) || revision < 1 || !context) throw new ApiError("Invalid analysis intent.", { code: "INVALID_REQUEST" });
  const key = randomUUID();
  if (!uuid.test(key)) throw new ApiError("Invalid analysis key.", { code: "INVALID_REQUEST" });
  return { contentId, revision, userId, context, key };
}
export function buildSharedAnalysisRequest(intent, csrf) {
  if (!intent || !uuid.test(intent.contentId || "") || !uuid.test(intent.userId || "") || !uuid.test(intent.key || "") || !intent.context || !csrf || !Number.isSafeInteger(intent.revision) || intent.revision < 1) throw new ApiError("Invalid analysis intent.", { code: "INVALID_REQUEST" });
  return { path: `/studio/contents/${intent.contentId}/ai-analysis`, options: { method: "POST", headers: { "X-CSRFToken": csrf, "X-Auth-Context": intent.context, "X-Expected-Revision": String(intent.revision), "Idempotency-Key": intent.key } } };
}
export function validateSharedAnalysis(data, content, limits) {
  if (!data || data.content_id !== content?.id || data.revision !== content.revision || (data.outcome !== undefined && !["recommended", "empty", "insufficient_source"].includes(data.outcome)) || !Array.isArray(data.recommendations) || !Number.isSafeInteger(limits?.max_ai_recommendations) || !Number.isSafeInteger(limits?.min_price_minor) || !Number.isSafeInteger(limits?.max_price_minor) || data.recommendations.length > limits.max_ai_recommendations || (data.outcome !== undefined && (data.outcome === "recommended") !== (data.recommendations.length > 0))) invalid();
  if (content.type === "image") { const { outcome, ...legacy } = data; validateImageAnalysis(legacy, content, limits); return { ...legacy, outcome }; }
  if (content.type !== "blog" || !content.document || !Array.isArray(content.sections)) invalid();
  const ids = new Set();
  for (const item of data.recommendations) {
    if (!uuid.test(item.id || "") || ids.has(item.id) || item.selection?.kind !== "text" || !Number.isInteger(item.score) || item.score < 0 || item.score > 100 || item.currency !== "INR" || !Number.isSafeInteger(item.suggested_price_minor) || item.suggested_price_minor < limits.min_price_minor || item.suggested_price_minor > limits.max_price_minor || typeof item.description !== "string" || item.description.length > 300 || typeof item.reason !== "string" || !item.reason.trim() || item.reason.length > 1000 || typeof item.price_reason !== "string" || !item.price_reason.trim() || item.price_reason.length > 1000) invalid();
    ids.add(item.id);
    try { validateTextRange(content.document, item.selection.range); if (content.sections.some((section) => rangesOverlap(content.document, section.selection.range, item.selection.range))) invalid(); } catch { invalid(); }
  }
  return data;
}
// Chargeable execution stays disabled until a separately authorized readiness gate exists.
export async function analyzeContent({ intent, content, limits, consent } = {}) {
  if (!deploymentAiEnabled() || !validAiLimits(limits) || typeof navigator === "undefined" || typeof navigator.locks?.request !== "function") throw new ApiError("AI recommendations are currently unavailable.", { code: "AI_DISABLED" });
  if (consent !== true || typeof window === "undefined") throw new ApiError("Explicit creator consent is required.", { code: "INVALID_REQUEST" });
  const csrf = await getCsrfToken();
  return dispatchAnalysisWithTransport({ intent, content, limits, csrf, storage: window.localStorage, request: apiRequest, refresh: getWallet, verifySession: getCurrentUser, withLock: navigator.locks?.request ? (name, action) => navigator.locks.request(name, { mode: "exclusive" }, action) : undefined });
}

const OPERATION_PREFIX = "granula:ai-intent:";
export function storeAnalysisIntent(storage, intent) {
  buildSharedAnalysisRequest(intent, "validated");
  const key = `${OPERATION_PREFIX}${intent.userId}`;
  if (storage.getItem(`${OPERATION_PREFIX}retired:${intent.userId}:${intent.key}`)) throw new ApiError("This AI request key has already been retired.", { code: "AI_REQUEST_ALREADY_RECORDED" });
  if (storage.getItem(key)) throw new ApiError("Review the earlier AI request before starting another.", { code: "AI_USAGE_PENDING" });
  storage.setItem(key, JSON.stringify({ userId: intent.userId, contentId: intent.contentId, revision: intent.revision, key: intent.key }));
}
export function readAnalysisIntent(storage, userId) {
  if (!uuid.test(userId || "")) throw new ApiError("Invalid account.", { code: "INVALID_REQUEST" });
  const raw = storage.getItem(`${OPERATION_PREFIX}${userId}`);
  if (!raw) return null;
  let value;
  try { value = JSON.parse(raw); } catch { throw new ApiError("The saved AI request cannot be verified.", { code: "INVALID_RESPONSE" }); }
  if (value.userId !== userId || !uuid.test(value.contentId || "") || !uuid.test(value.key || "") || !Number.isSafeInteger(value.revision) || value.revision < 1) throw new ApiError("The saved AI request cannot be verified.", { code: "INVALID_RESPONSE" });
  if (value.responseHandled !== undefined && typeof value.responseHandled !== "boolean") throw new ApiError("The saved AI request cannot be verified.", { code: "INVALID_RESPONSE" });
  return { userId, contentId: value.contentId, revision: value.revision, key: value.key, responseHandled: value.responseHandled === true };
}
// Retirement writes the permanent marker before removing the active record. If the
// latter write was interrupted, finish it only while holding the account lock.
function clearRetiredActiveIntent(storage, userId) {
  const intent = readAnalysisIntent(storage, userId);
  if (!intent) return null;
  const marker = storage.getItem(`${OPERATION_PREFIX}retired:${userId}:${intent.key}`);
  if (["settled-response-handled", "settled-response-lost", "pre-reservation"].includes(marker)) {
    storage.removeItem(`${OPERATION_PREFIX}${userId}`);
    return null;
  }
  return intent;
}
export async function recoverRetiredAnalysisIntent({ storage, userId, context, withLock, verifySession }) {
  if (typeof withLock !== "function" || typeof verifySession !== "function") throw new ApiError("Safe recovery is unavailable.", { code: "AI_LOCK_UNAVAILABLE" });
  return withLock(`granula-ai:${userId}`, async () => {
    const session = await verifySession();
    if (session.user?.id !== userId || session.context !== context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
    return clearRetiredActiveIntent(storage, userId);
  });
}
// Preserve the identity of the original analysis, independent of later section revisions.
export async function markAnalysisResponseHandled({ storage, intent, withLock, verifySession }) {
  if (!intent || typeof withLock !== "function" || typeof verifySession !== "function") throw new ApiError("Safe recovery is unavailable.", { code: "AI_LOCK_UNAVAILABLE" });
  return withLock(`granula-ai:${intent.userId}`, async () => {
    const session = await verifySession();
    if (session.user?.id !== intent.userId || session.context !== intent.context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
    const current = readAnalysisIntent(storage, intent.userId);
    if (!current || current.key !== intent.key || current.contentId !== intent.contentId || current.revision !== intent.revision) throw new ApiError("The recorded request changed.", { code: "INVALID_STATE" });
    storage.setItem(`${OPERATION_PREFIX}${intent.userId}`, JSON.stringify({ ...current, responseHandled: true }));
    return current;
  });
}
export async function reconcileAnalysisIntent(storage, userId, context, getUsage = getUsageByKey, signal) {
  const intent = readAnalysisIntent(storage, userId);
  if (!intent) return null;
  const usage = await getUsage(intent.key, { context, signal });
  if (usage.key !== intent.key || usage.source !== `${intent.contentId}:${intent.revision}`) throw new ApiError("The usage record does not match the original request.", { code: "INVALID_RESPONSE" });
  return { intent, usage };
}
export function analysisErrorMessage(problem) {
  if (problem?.status === 401 || problem?.status === 403) return "Wallet access could not be verified. Restore your session and check again; the request remains recorded.";
  if (problem?.status === 404) return "No matching usage record was returned. This does not confirm settlement; check the account and contact support if it remains missing.";
  const codes = [problem?.code, ...(Array.isArray(problem?.details) ? problem.details.map((item) => item.code) : [])];
  const messages = {
    INSUFFICIENT_CREDITS: "Not enough Granula Coins. Check your wallet for recharge availability.",
    AI_REQUEST_ALREADY_RECORDED: "This request was already recorded. Review wallet usage before continuing.",
    STALE_REVISION: "The draft changed. Reload it before starting a new analysis.",
    AI_INPUT_TOO_LARGE: "The content is too large for analysis. Shorten it or use manual selection.",
    AI_INVALID_RESULT: "The provider returned an invalid result. Manual selection remains available.",
    AI_UNAVAILABLE: "AI is unavailable. Review wallet usage before trying again.",
    AI_USAGE_PENDING: "AI usage is pending. Review wallet usage; do not submit again.",
    PROVIDER_TIMEOUT: "The provider timed out. The billing outcome may still be pending.",
    PROVIDER_OUTCOME_UNKNOWN: "The provider outcome is unknown. Review wallet usage before continuing.",
    INVALID_RESPONSE: "The wallet response could not be verified. Keep the request recorded and contact support.",
    AUTH_CONTEXT_CHANGED: "Your session changed. Sign in again before checking this request.",
    AI_SETTLEMENT_PENDING: "Billing settlement is pending. Review wallet usage before continuing.",
  };
  return codes.slice().reverse().map((code) => messages[code]).find(Boolean) || "Analysis could not be confirmed. Review wallet usage before continuing.";
}
function retirePreReservationIntent(storage, intent) {
  const current = readAnalysisIntent(storage, intent.userId);
  if (!current || current.key !== intent.key || current.contentId !== intent.contentId || current.revision !== intent.revision) throw new ApiError("The recorded request changed.", { code: "INVALID_STATE" });
  storage.setItem(`${OPERATION_PREFIX}retired:${intent.userId}:${intent.key}`, "pre-reservation");
  storage.removeItem(`${OPERATION_PREFIX}${intent.userId}`);
}
/** Internal transport; all production calls pass through the execution gate. */
async function dispatchAnalysisWithTransport({ intent, content, limits, csrf, storage, request, refresh, verifySession, withLock }) {
  if (typeof withLock !== "function") throw new ApiError("Safe cross-tab coordination is unavailable.", { code: "AI_LOCK_UNAVAILABLE" });
  return withLock(`granula-ai:${intent.userId}`, async () => {
  if (content?.id !== intent.contentId || content.revision !== intent.revision || content.creator?.id !== intent.userId) throw new ApiError("The saved draft or account changed.", { code: "INVALID_STATE" });
  if (typeof verifySession !== "function") throw new ApiError("Session verification required.", { code: "AUTH_CONTEXT_REQUIRED" });
  const session = await verifySession();
  if (session.user?.id !== intent.userId || session.context !== intent.context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
  const prepared = buildSharedAnalysisRequest(intent, csrf);
  clearRetiredActiveIntent(storage, intent.userId);
  storeAnalysisIntent(storage, intent);
  try {
    const response = await request(prepared.path, prepared.options);
    if (response.headers.get("X-Auth-Context") !== intent.context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
    if (response.headers.get("X-Content-Revision") !== String(intent.revision)) throw new ApiError("The draft changed.", { code: "STALE_REVISION" });
    const current = await verifySession();
    if (current.user?.id !== intent.userId || current.context !== intent.context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
    const analysis = validateSharedAnalysis(response.data, content, limits);
    if (analysis.outcome === "insufficient_source") retirePreReservationIntent(storage, intent);
    return analysis;
  } catch (problem) {
    if (problem.status === 402 && problem.code === "INSUFFICIENT_CREDITS") {
      const current = await verifySession();
      if (current.user?.id === intent.userId && current.context === intent.context) retirePreReservationIntent(storage, intent);
    }
    throw problem;
  } finally {
    await Promise.allSettled(["summary", "usage", "ledger"].map((kind) => refresh(kind, { context: intent.context })));
    if (typeof window !== "undefined") window.dispatchEvent(new Event("granula:wallet-refresh"));
  }
  });
}

export async function pollAnalysisRecovery({ lookup, signal, onUpdate = () => {}, sleep, now = Date.now, random = Math.random }) {
  const started = now();
  let attempt = 0;
  while (!signal?.aborted && now() - started < 120000) {
    let result, retryAfter = 0, missing = false;
    try { result = await lookup(signal); } catch (error) {
      if (signal?.aborted) return;
      if (error.status !== 404 && error.status !== 429) { onUpdate({ error }); return; }
      missing = true;
      retryAfter = (error.retryAfter || 0) * 1000;
      onUpdate({ error });
    }
    if (signal?.aborted) return;
    if (result) { onUpdate({ result }); if (!result.usage || result.usage.status !== "pending") return; }
    else if (!missing) return;
    const base = [2000, 4000, 8000][attempt++] || 15000;
    const delay = Math.max(retryAfter, Math.round(base * (0.9 + random() * 0.2)));
    if (now() - started + delay >= 120000) return;
    try { await sleep(delay, signal); } catch { return; }
  }
}
export async function retireSettledAnalysis({ storage, userId, context, withLock, verifySession, getUsage = getUsageByKey, refresh = getWallet, responseLost, responseHandled, expectedIntent }) {
  if ((responseLost !== true && responseHandled !== true) || typeof withLock !== "function") throw new ApiError("Confirm the response is unavailable and retry with cross-tab coordination.", { code: "AI_LOCK_UNAVAILABLE" });
  return withLock(`granula-ai:${userId}`, async () => {
    const session = await verifySession();
    if (session.user?.id !== userId || session.context !== context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
    const original = readAnalysisIntent(storage, userId);
    if (expectedIntent && (!original || original.key !== expectedIntent.key || original.contentId !== expectedIntent.contentId || original.revision !== expectedIntent.revision)) throw new ApiError("The recorded request changed.", { code: "INVALID_STATE" });
    const result = await reconcileAnalysisIntent(storage, userId, context, getUsage);
    if (!result || (responseHandled === true && !result.intent.responseHandled) || result.usage.status !== "settled" || !Number.isSafeInteger(result.usage.charge_gc) || result.usage.charge_gc < 0) throw new ApiError("Billing is not confirmed settled.", { code: "AI_USAGE_PENDING" });
    const refreshed = await Promise.allSettled(["summary", "usage", "ledger"].map((kind) => refresh(kind, { context })));
    if (refreshed.some((entry) => entry.status !== "fulfilled")) throw new ApiError("Wallet refresh failed; the request remains recorded.", { code: "AI_USAGE_PENDING" });
    const current = await verifySession();
    if (current.user?.id !== userId || current.context !== context) throw new ApiError("Your session changed.", { code: "AUTH_CONTEXT_CHANGED" });
    const intent = readAnalysisIntent(storage, userId);
    if (!intent || intent.key !== result.intent.key || intent.contentId !== result.intent.contentId || intent.revision !== result.intent.revision) throw new ApiError("The recorded request changed.", { code: "INVALID_STATE" });
    storage.setItem(`${OPERATION_PREFIX}retired:${userId}:${intent.key}`, responseHandled ? "settled-response-handled" : "settled-response-lost");
    storage.removeItem(`${OPERATION_PREFIX}${userId}`);
    if (typeof window !== "undefined") window.dispatchEvent(new Event("granula:wallet-refresh"));
    return result;
  });
}
