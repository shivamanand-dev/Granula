import { apiRequest } from "../../../lib/api/client.js";
import { getCsrfToken } from "../../../lib/api/csrf.js";
import { getCurrentUser } from "../../../lib/api/auth.js";
import { ApiError } from "../../../lib/api/errors.js";
import { validateAnalysis } from "../utils/recommendationValidation.js";

// The deployed configuration has no AI readiness field. Enabling this requires
// a separately approved trusted readiness source and server-confirmed limits.
export const AI_READINESS = Object.freeze({
  backendReady: false,
  ownerAuthorized: false,
  limits: null,
});
export function aiAvailable(readiness = AI_READINESS) {
  const limits = readiness?.limits;
  return (
    readiness?.backendReady === true &&
    readiness?.ownerAuthorized === true &&
    Number.isSafeInteger(limits?.min_price_minor) &&
    limits.min_price_minor > 0 &&
    Number.isSafeInteger(limits?.max_price_minor) &&
    limits.max_price_minor >= limits.min_price_minor &&
    Number.isSafeInteger(limits?.max_ai_recommendations) &&
    limits.max_ai_recommendations > 0
  );
}

export function buildAnalysisRequest(
  contentId,
  context,
  revision,
  csrf,
  signal,
) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      contentId,
    ) ||
    !context ||
    !csrf ||
    !Number.isSafeInteger(revision) ||
    revision < 1
  )
    throw new ApiError("Invalid analysis request.", {
      code: "INVALID_REQUEST",
    });
  return {
    path: `/studio/contents/${contentId}/ai-analysis`,
    options: {
      method: "POST",
      headers: {
        "X-CSRFToken": csrf,
        "X-Auth-Context": context,
        "X-Expected-Revision": String(revision),
      },
      signal,
    },
  };
}

export async function analyzeImage({ content, context, userId, signal }) {
  if (!aiAvailable(AI_READINESS))
    throw new ApiError("AI recommendations are currently unavailable.", {
      code: "AI_DISABLED",
    });
  if (
    !content ||
    content.type !== "image" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      content.id,
    ) ||
    content.creator?.id !== userId ||
    !Number.isSafeInteger(content.image?.width) ||
    content.image.width < 1 ||
    !Number.isSafeInteger(content.image?.height) ||
    content.image.height < 1 ||
    content.status !== "draft" ||
    content.first_published_at ||
    !context ||
    !userId ||
    !Number.isSafeInteger(content.revision) ||
    content.revision < 1
  )
    throw new ApiError("Analysis requires an editable saved image draft.", {
      code: "INVALID_STATE",
    });
  const abort = new AbortController();
  const cancel = () => abort.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) abort.abort();
  const timer = setTimeout(cancel, 25000);
  try {
    const session = await getCurrentUser({ signal: abort.signal });
    if (session.user.id !== userId || session.context !== context)
      throw new ApiError("Your session changed.", {
        code: "AUTH_CONTEXT_CHANGED",
      });
    const csrf = await getCsrfToken();
    if (abort.signal.aborted) throw new DOMException("Cancelled", "AbortError");
    const request = buildAnalysisRequest(
      content.id,
      context,
      content.revision,
      csrf,
      abort.signal,
    );
    const response = await apiRequest(request.path, request.options);
    if (response.headers.get("X-Auth-Context") !== context)
      throw new ApiError("Your session changed.", {
        code: "AUTH_CONTEXT_CHANGED",
      });
    if (response.headers.get("X-Content-Revision") !== String(content.revision))
      throw new ApiError("Your draft changed.", { code: "STALE_REVISION" });
    return validateAnalysis(response.data, content, AI_READINESS.limits);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
