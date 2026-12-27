import { apiRequest } from "../../../lib/api/client.js";
import { getCsrfToken } from "../../../lib/api/csrf.js";
import { ApiError } from "../../../lib/api/errors.js";
import { UUID } from "../../reader/services/content.service.js";
import { sameTextSelection } from "../utils/blogDocument.js";

function fail(message = "The server returned invalid blog data.") {
  throw new ApiError(message, { code: "INVALID_RESPONSE" });
}
function contentPath(id) {
  if (!UUID.test(id || "")) fail("Invalid blog identifier.");
  return `/studio/contents/${id}`;
}
function verifyContext(response, context) {
  if (!context || response.headers.get("X-Auth-Context") !== context)
    throw new ApiError("Your session changed. Please sign in again.", {
      code: "AUTH_CONTEXT_CHANGED",
    });
}
function revision(response) {
  const value = response.data?.revision;
  if (
    !Number.isSafeInteger(value) ||
    value < 1 ||
    response.headers.get("X-Content-Revision") !== String(value)
  )
    fail("The server returned an inconsistent revision.");
  return value;
}
export function validateOwnerBlog(data, id) {
  if (
    !UUID.test(data?.id || "") ||
    (id && data.id !== id) ||
    data.type !== "blog" ||
    !["draft", "published", "unpublished"].includes(data.status) ||
    !Number.isSafeInteger(data.revision) ||
    data.revision < 1 ||
    typeof data.title !== "string" ||
    typeof data.description !== "string" ||
    !Array.isArray(data.document?.blocks) ||
    !Array.isArray(data.sections)
  )
    fail();
  if (
    !Object.hasOwn(data, "first_published_at") ||
    (data.status === "draft" && data.first_published_at !== null) ||
    (data.status !== "draft" &&
      (typeof data.first_published_at !== "string" ||
        !Number.isFinite(Date.parse(data.first_published_at))))
  )
    fail();
  return data;
}
async function mutate(
  path,
  {
    body,
    context,
    expectedRevision,
    key,
    method = "POST",
    signal,
    expectedStatus,
  },
) {
  if (!context)
    throw new ApiError("Restore your session before editing.", {
      code: "AUTH_CONTEXT_REQUIRED",
    });
  if (key !== undefined && !/^[A-Za-z0-9._:-]{16,128}$/.test(key))
    fail("Invalid creation key.");
  if (
    expectedRevision !== undefined &&
    (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)
  )
    fail("Invalid revision.");
  if (key === undefined && expectedRevision === undefined)
    fail("A revision is required.");
  const headers = {
    "X-CSRFToken": await getCsrfToken(),
    "X-Auth-Context": context,
  };
  if (key !== undefined) headers["Idempotency-Key"] = key;
  if (expectedRevision !== undefined)
    headers["X-Expected-Revision"] = String(expectedRevision);
  const response = await apiRequest(path, { method, body, headers, signal });
  verifyContext(response, context);
  if (expectedStatus && response.status !== expectedStatus) fail();
  revision(response);
  return response.data;
}
export async function createBlog(body, options) {
  const data = await mutate("/studio/blogs", { ...options, body });
  return validateOwnerBlog(data);
}
export async function getOwnedBlog(id, { context, signal } = {}) {
  const response = await apiRequest(contentPath(id), { signal });
  verifyContext(response, context);
  revision(response);
  return validateOwnerBlog(response.data, id);
}
export async function updateBlog(id, body, options) {
  const data = await mutate(contentPath(id), {
    ...options,
    method: "PATCH",
    body,
  });
  return validateOwnerBlog(data, id);
}
export async function listOwnedBlogs({ context, page = 1, status = "all", signal } = {}) {
  if (!["all", "draft", "published", "unpublished"].includes(status)) throw new ApiError("Invalid publication status.");
  if (!Number.isSafeInteger(page) || page < 1) fail("Invalid page number.");
  const response = await apiRequest(`/studio/contents?type=blog&page=${page}${status === "all" ? "" : `&status=${status}`}`, {
    signal,
  });
  verifyContext(response, context);
  if (response.data?.page !== page || !Array.isArray(response.data.results))
    fail();
  return response.data;
}
export async function createTextSection(id, body, options) {
  const data = await mutate(`${contentPath(id)}/sections`, {
    ...options,
    body,
  });
  const section = data.section;
  if (
    !UUID.test(section?.id || "") ||
    section.content_id !== id ||
    !sameTextSelection(section.selection, body.selection) ||
    section.currency !== "INR" ||
    section.price_minor !== body.price_minor ||
    (body.name !== undefined && section.name !== body.name) ||
    data.revision <= options.expectedRevision
  )
    fail("The server returned an inconsistent premium section.");
  return data;
}
export async function updateTextSection(id, sectionId, body, options) {
  if (!UUID.test(sectionId || "")) fail();
  const data = await mutate(`${contentPath(id)}/sections/${sectionId}`, {
    ...options,
    method: "PATCH",
    body,
    expectedStatus: 200,
  });
  const section = data.section;
  if (
    section?.id !== sectionId ||
    section.content_id !== id ||
    section.selection?.kind !== "text" ||
    section.currency !== "INR" ||
    (section.price_minor !== null &&
      (!Number.isSafeInteger(section.price_minor) ||
        section.price_minor <= 0)) ||
    data.revision <= options.expectedRevision
  )
    fail();
  return data;
}
export async function deleteTextSection(id, sectionId, options) {
  if (!UUID.test(sectionId || "")) fail();
  const data = await mutate(`${contentPath(id)}/sections/${sectionId}`, {
    ...options,
    method: "DELETE",
    expectedStatus: 200,
  });
  if (data.revision <= options.expectedRevision) fail();
  return data;
}

export async function getBlogPriceLimits(signal) {
  const { data } = await apiRequest("/config", { signal });
  const { min_price_minor: min, max_price_minor: max } = data || {};
  return data?.currency === "INR" &&
    Number.isSafeInteger(min) &&
    Number.isSafeInteger(max) &&
    min > 0 &&
    max >= min
    ? { min, max }
    : null;
}
export async function getBlogPreview(
  id,
  { context, expectedRevision, signal } = {},
) {
  const response = await apiRequest(`${contentPath(id)}/preview`, { signal });
  verifyContext(response, context);
  const rev = revision(response);
  const data = response.data;
  if (
    data?.id !== id ||
    data.type !== "blog" ||
    rev !== expectedRevision ||
    !Array.isArray(data.blocks) ||
    !Array.isArray(data.sections) ||
    typeof data.title !== "string" || typeof data.description !== "string" ||
    typeof data.creator?.display_name !== "string" ||
    data.sections.some((s) => !UUID.test(s.id || "") || s.kind !== "text" || s.access !== "locked" || s.currency !== "INR" || (s.price_minor !== null && (!Number.isSafeInteger(s.price_minor) || s.price_minor <= 0))) ||
    new Set(data.sections.map((s) => s.id)).size !== data.sections.length
  )
    fail("The safe preview is unavailable or out of date.");
  const sectionIds = new Set(data.sections.map((section) => section.id));
  for (const block of data.blocks) {
    if (
      !UUID.test(block.id || "") ||
      ![
        "paragraph",
        "heading_1",
        "heading_2",
        "quote",
        "bullet_item",
        "ordered_item",
      ].includes(block.kind) ||
      !Array.isArray(block.fragments)
    )
      fail();
    for (const fragment of block.fragments) {
      if (fragment.kind === "locked") {
        if (
          !sectionIds.has(fragment.section_id) ||
          Object.keys(fragment).some(
            (key) => !["kind", "section_id"].includes(key),
          )
        )
          fail("Unsafe preview response.");
      } else if (fragment.kind === "free") {
        if (
          !Array.isArray(fragment.runs) ||
          fragment.runs.some(
            (run) =>
              typeof run.text !== "string" ||
              !Array.isArray(run.marks) ||
              run.marks.some(
                (mark) =>
                  !["bold", "italic", "underline", "code"].includes(mark),
              ),
          )
        )
          fail();
      } else fail();
    }
  }
  return data;
}
export async function publishBlog(id, options) {
  return validateOwnerBlog(
    await mutate(`${contentPath(id)}/publish`, options),
    id,
  );
}
export async function unpublishBlog(id, options) {
  return validateOwnerBlog(
    await mutate(`${contentPath(id)}/unpublish`, options),
    id,
  );
}
