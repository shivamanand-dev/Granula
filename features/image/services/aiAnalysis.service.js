import { ApiError } from "../../../lib/api/errors.js";
import { analyzeContent, buildSharedAnalysisRequest, createAnalysisIntent } from "../../wallet/ai.service.js";

// A separate trusted readiness decision is required before generation can run.
export const AI_READINESS = Object.freeze({ backendReady: false, ownerAuthorized: false, limits: null });
export function aiAvailable(readiness = AI_READINESS) {
  const limits = readiness?.limits;
  return readiness?.backendReady === true && readiness?.ownerAuthorized === true && Number.isSafeInteger(limits?.min_price_minor) && limits.min_price_minor > 0 && Number.isSafeInteger(limits?.max_price_minor) && limits.max_price_minor >= limits.min_price_minor && Number.isSafeInteger(limits?.max_ai_recommendations) && limits.max_ai_recommendations > 0;
}
// Compatibility adapter; the request is built by the shared v1.3.1 service.
export function buildAnalysisRequest(contentId, context, revision, csrf, signal, userId = contentId, randomUUID) {
  const intent = createAnalysisIntent({ contentId, revision, userId, context }, randomUUID);
  const request = buildSharedAnalysisRequest(intent, csrf);
  return { ...request, options: { ...request.options, signal } };
}
export async function analyzeImage(options) {
  if (!aiAvailable()) throw new ApiError("AI recommendations are currently unavailable.", { code: "AI_DISABLED" });
  return analyzeContent(options);
}
