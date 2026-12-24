import { apiRequest } from "../../../lib/api/client.js";
import { getCsrfToken } from "../../../lib/api/csrf.js";
import { ApiError } from "../../../lib/api/errors.js";
import { validRect, overlaps } from "../geometry/rectangles.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function id(value) {
  if (typeof value !== "string" || !UUID.test(value))
    throw new ApiError("Invalid content identifier.");
  return value;
}
function path(contentId) {
  return `/studio/contents/${id(contentId)}`;
}
function checkRevision(response) {
  const revision = response.data?.revision;
  if (
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    response.headers.get("X-Content-Revision") !== String(revision)
  )
    throw new ApiError(
      "The server returned an inconsistent revision. Reload your draft.",
      {
        code: "INVALID_RESPONSE",
        requestId: response.headers.get("X-Request-ID"),
      },
    );
  return response.data;
}
function checkContext(response, context) {
  if (!context || response.headers.get("X-Auth-Context") !== context)
    throw new ApiError("Your session changed. Reload your draft.", {
      code: "AUTH_CONTEXT_CHANGED",
    });
}
async function mutation(url, { context, revision, key, body, method, signal }) {
  if (!context)
    throw new ApiError("Restore your session before editing.", {
      code: "AUTH_CONTEXT_REQUIRED",
    });
  if (key === undefined && (!Number.isSafeInteger(revision) || revision < 1))
    throw new ApiError("A valid revision is required.");
  if (
    key !== undefined &&
    (typeof key !== "string" || !/^[A-Za-z0-9._:-]{16,128}$/.test(key))
  )
    throw new ApiError("A valid idempotency key is required.");
  const headers = {
    "X-CSRFToken": await getCsrfToken(),
    "X-Auth-Context": context,
  };
  if (revision !== undefined) headers["X-Expected-Revision"] = String(revision);
  if (key !== undefined) headers["Idempotency-Key"] = key;
  const response = await apiRequest(url, { method, headers, body, signal });
  checkContext(response, context);
  return checkRevision(response);
}
export function uploadImage({ form, context, key, signal }) {
  if (!(form instanceof FormData) || !key)
    throw new ApiError("An upload form and idempotency key are required.");
  return mutation("/studio/images", {
    method: "POST",
    body: form,
    context,
    key,
    signal,
  });
}
export async function getOwnedImage(contentId, { context, signal } = {}) {
  const response = await apiRequest(path(contentId), { signal });
  checkContext(response, context);
  const data = checkRevision(response);
  if (
    data.id !== contentId ||
    data.type !== "image" ||
    !["draft", "published", "unpublished"].includes(data.status) ||
    !Array.isArray(data.sections) ||
    !Number.isSafeInteger(data.image?.width) ||
    data.image.width <= 0 ||
    !Number.isSafeInteger(data.image?.height) ||
    data.image.height <= 0 ||
    data.image.original_url !==
      `/api/v1/studio/contents/${contentId}/original-image/`
  )
    throw new ApiError("Invalid image draft response.", {
      code: "INVALID_RESPONSE",
    });
  if (
    !data.sections.every(
      (section, index) =>
        UUID.test(section.id) &&
        section.content_id === contentId &&
        section.selection?.kind === "image_region" &&
        validRect(
          section.selection.rect,
          data.image.width,
          data.image.height,
        ) &&
        section.currency === "INR" &&
        (section.price_minor === null ||
          (Number.isSafeInteger(section.price_minor) &&
            section.price_minor > 0)) &&
        !data.sections
          .slice(0, index)
          .some(
            (previous) =>
              previous.id === section.id ||
              overlaps(previous.selection.rect, section.selection.rect),
          ),
    )
  )
    throw new ApiError("Invalid image section response.", {
      code: "INVALID_RESPONSE",
    });
  return data;
}
export async function getOwnerOriginal(
  contentId,
  { context, revision, signal } = {},
) {
  const response = await apiRequest(`${path(contentId)}/original-image`, {
    responseType: "png",
    signal,
  });
  checkContext(response, context);
  if (
    revision !== undefined &&
    response.headers.get("X-Content-Revision") !== String(revision)
  )
    throw new ApiError(
      "The image changed while it was loading. Reload the draft.",
      { code: "INVALID_RESPONSE" },
    );
  return response.data;
}
export async function listOwnedImages({ context, page = 1, signal } = {}) {
  if (!Number.isSafeInteger(page) || page < 1)
    throw new ApiError("Invalid page number.");
  const response = await apiRequest(
    `/studio/contents?type=image&page=${page}`,
    { signal },
  );
  checkContext(response, context);
  if (!Array.isArray(response.data?.results))
    throw new ApiError("Invalid image list.", { code: "INVALID_RESPONSE" });
  return response.data;
}
export function updateMetadata(contentId, body, options) {
  return mutation(path(contentId), { ...options, method: "PATCH", body });
}
export function createSection(contentId, body, options) {
  return mutation(`${path(contentId)}/sections`, {
    ...options,
    method: "POST",
    body,
  });
}
export function updateSection(contentId, sectionId, body, options) {
  return mutation(`${path(contentId)}/sections/${id(sectionId)}`, {
    ...options,
    method: "PATCH",
    body,
  });
}
export function deleteSection(contentId, sectionId, options) {
  return mutation(`${path(contentId)}/sections/${id(sectionId)}`, {
    ...options,
    method: "DELETE",
  });
}
