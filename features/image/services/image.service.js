import { matchesApiPath } from "../../../lib/api/mediaPath.js";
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
    !Object.hasOwn(data, "first_published_at") ||
    (data.status === "draft" && data.first_published_at !== null) ||
    (data.status !== "draft" &&
      (typeof data.first_published_at !== "string" ||
        !Number.isFinite(Date.parse(data.first_published_at)))) ||
    !Array.isArray(data.sections) ||
    !Number.isSafeInteger(data.image?.width) ||
    data.image.width <= 0 ||
    !Number.isSafeInteger(data.image?.height) ||
    data.image.height <= 0 ||
    !matchesApiPath(data.image.original_url, `/api/v1/studio/contents/${contentId}/original-image/`)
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
export async function listOwnedImages({ context, page = 1, status = "all", signal } = {}) {
  if (!["all", "draft", "published", "unpublished"].includes(status)) throw new ApiError("Invalid publication status.");
  if (!Number.isSafeInteger(page) || page < 1)
    throw new ApiError("Invalid page number.");
  const response = await apiRequest(
    `/studio/contents?type=image&page=${page}${status === "all" ? "" : `&status=${status}`}`,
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

export async function getImagePreview(content, { context, signal } = {}) {
  const response = await apiRequest(`${path(content.id)}/preview`, { signal });
  checkContext(response, context);
  const data = checkRevision(response);
  if (data.revision !== content.revision)
    throw new ApiError("The preview is out of date.", {
      code: "STALE_REVISION",
    });
  const expectedUrl = `/api/v1/studio/contents/${content.id}/preview-image/?revision=${content.revision}`;
  if (
    data.id !== content.id ||
    data.type !== "image" ||
    data.revision !== content.revision ||
    data.status !== content.status ||
    data.title !== content.title ||
    data.description !== content.description ||
    data.image?.width !== content.image.width ||
    data.image?.height !== content.image.height ||
    !matchesApiPath(data.image?.preview_url, expectedUrl) ||
    !Array.isArray(data.sections) ||
    data.sections.length !== content.sections.length
  )
    throw new ApiError("The preview does not match the saved draft.", {
      code: "INVALID_RESPONSE",
    });
  const seen = new Set();
  for (const section of data.sections) {
    const owner = content.sections.find((item) => item.id === section.id);
    if (
      !owner ||
      seen.has(section.id) ||
      section.kind !== "image_region" ||
      section.access !== "locked" ||
      section.currency !== "INR" ||
      section.price_minor !== owner.price_minor ||
      !validRect(section.rect, data.image.width, data.image.height) ||
      ["x", "y", "width", "height"].some(
        (key) => section.rect[key] !== owner.selection.rect[key],
      )
    )
      throw new ApiError("Invalid protected preview region.", {
        code: "INVALID_RESPONSE",
      });
    seen.add(section.id);
  }
  return {
    id: data.id,
    title: data.title,
    description: data.description,
    revision: data.revision,
    status: data.status,
    image: {
      width: data.image.width,
      height: data.image.height,
      preview_url: expectedUrl,
    },
    sections: data.sections.map((section) => ({
      id: section.id,
      kind: section.kind,
      rect: {
        x: section.rect.x,
        y: section.rect.y,
        width: section.rect.width,
        height: section.rect.height,
      },
      price_minor: section.price_minor,
      currency: section.currency,
      access: section.access,
    })),
  };
}

export async function getSafePreviewImage(
  contentId,
  revision,
  { context, signal } = {},
) {
  if (!Number.isSafeInteger(revision) || revision < 1)
    throw new ApiError("Invalid preview revision.");
  const response = await apiRequest(
    `${path(contentId)}/preview-image?revision=${revision}`,
    { responseType: "png", signal },
  );
  checkContext(response, context);
  if (response.headers.get("X-Content-Revision") !== String(revision))
    throw new ApiError("The preview is out of date.", {
      code: "STALE_REVISION",
    });
  return response.data;
}

/** Only the documented, revision-pinned owner-safe URL may be used in Studio. */
export function studioPreviewRevision(item) {
  if (
    !item ||
    item.type !== "image" ||
    !UUID.test(item.id || "") ||
    !Number.isSafeInteger(item.revision) ||
    item.revision < 1
  )
    return null;
  return matchesApiPath(item.preview_url,
    `/api/v1/studio/contents/${item.id}/preview-image/?revision=${item.revision}`)
    ? item.revision
    : null;
}

export function publishImage(contentId, options) {
  return mutation(`${path(contentId)}/publish`, { ...options, method: "POST" });
}
export function unpublishImage(contentId, options) {
  return mutation(`${path(contentId)}/unpublish`, {
    ...options,
    method: "POST",
  });
}
