import { matchesApiPath } from "../../../lib/api/mediaPath.js";
import { apiRequest } from "../../../lib/api/client.js";
import { ApiError } from "../../../lib/api/errors.js";
import { validRect, overlaps } from "../../image/geometry/rectangles.js";

export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const marks = new Set(["bold", "italic", "underline", "code"]);
const blocks = new Set([
  "paragraph",
  "heading_1",
  "heading_2",
  "quote",
  "bullet_item",
  "ordered_item",
]);
function invalid() {
  throw new ApiError("The server returned invalid content.", {
    code: "INVALID_RESPONSE",
  });
}
function id(value) {
  if (!UUID.test(value || "")) invalid();
  return value;
}
function validRuns(runs) {
  return (
    Array.isArray(runs) &&
    runs.every(
      (run) =>
        typeof run.text === "string" &&
        !/[\r\n]/.test(run.text) &&
        Array.isArray(run.marks) &&
        run.marks.every((mark) => marks.has(mark)),
    )
  );
}
function contextCheck(response, context) {
  if (!context || response.headers.get("X-Auth-Context") !== context)
    throw new ApiError("Your session changed. Sign in again.", {
      code: "AUTH_CONTEXT_CHANGED",
    });
}

export function validateDetail(data, contentId) {
  id(contentId);
  if (
    data?.id !== contentId ||
    !["blog", "image"].includes(data.type) ||
    typeof data.title !== "string" ||
    typeof data.description !== "string" ||
    typeof data.creator?.display_name !== "string" ||
    !Array.isArray(data.sections)
  )
    invalid();
  const seen = new Set();
  for (const section of data.sections) {
    if (
      !UUID.test(section.id || "") ||
      seen.has(section.id) ||
      section.kind !== (data.type === "image" ? "image_region" : "text") ||
      !Number.isSafeInteger(section.price_minor) ||
      section.price_minor <= 0 ||
      section.currency !== "INR" ||
      (section.name !== undefined && (typeof section.name !== "string" || section.name.length > 100)) ||
      !["locked", "owner", "purchased"].includes(section.access)
    )
      invalid();
    seen.add(section.id);
    if (
      data.type === "image" &&
      (!validRect(section.rect, data.image?.width, data.image?.height) ||
        data.sections.some(
          (other) =>
            other !== section &&
            other.rect &&
            overlaps(other.rect, section.rect),
        ))
    )
      invalid();
  }
  if (data.type === "image") {
    if (
      !matchesApiPath(data.image?.preview_url, `/api/v1/content/${contentId}/preview-image/`) ||
      !Number.isSafeInteger(data.image.width) ||
      !Number.isSafeInteger(data.image.height) ||
      data.image.width <= 0 ||
      data.image.height <= 0
    )
      invalid();
  } else {
    if (!Array.isArray(data.blocks)) invalid();
    const blockIds = new Set();
    for (const block of data.blocks) {
      if (
        !UUID.test(block.id || "") ||
        blockIds.has(block.id) ||
        !blocks.has(block.kind) ||
        !Array.isArray(block.fragments)
      )
        invalid();
      blockIds.add(block.id);
      const blockSections = new Set();
      for (const fragment of block.fragments) {
        if (fragment.kind === "free") {
          if (!validRuns(fragment.runs)) invalid();
        } else if (fragment.kind === "locked") {
          if (
            !seen.has(fragment.section_id) ||
            blockSections.has(fragment.section_id) ||
            Object.keys(fragment).some(
              (key) => !["kind", "section_id"].includes(key),
            )
          )
            invalid();
          blockSections.add(fragment.section_id);
        } else invalid();
      }
    }
  }
  return data;
}

// Copy only the documented public fields into component state.
export function publicBlogProjection(data) {
  return {
    id: data.id, type: data.type, title: data.title, description: data.description,
    category: data.category, published_at: data.published_at,
    creator: { id: data.creator.id, display_name: data.creator.display_name, bio: data.creator.bio },
    sections: data.sections.map(({ id, kind, price_minor, currency, access, name }) => ({ id, kind, price_minor, currency, access, ...(name !== undefined ? { name } : {}) })),
    blocks: data.blocks.map(({ id, kind, fragments }) => ({ id, kind, fragments: fragments.map((fragment) => fragment.kind === "locked"
      ? { kind: "locked", section_id: fragment.section_id }
      : { kind: "free", runs: fragment.runs.map(({ text, marks }) => ({ text, marks: [...marks] })) }) })),
  };
}

export async function getPublicContent(contentId, { signal } = {}) {
  const response = await apiRequest(`/content/${id(contentId)}`, { signal });
  const data = validateDetail(response.data, contentId);
  return data.type === "blog" ? publicBlogProjection(data) : data;
}

export async function getPublicImage(contentId, { signal } = {}) {
  const response = await apiRequest(`/content/${id(contentId)}/preview-image`, {
    signal,
    responseType: "png",
  });
  return response.data;
}

export async function pngDimensions(blob) {
  const bytes = new Uint8Array(await blob.slice(0, 24).arrayBuffer());
  if (
    bytes.length !== 24 ||
    String.fromCharCode(...bytes.slice(12, 16)) !== "IHDR"
  )
    invalid();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

export async function checkSectionAccess({ contentId, sectionId, kind, context, signal }) {
  id(contentId); id(sectionId);
  if (!["text", "image_region"].includes(kind)) invalid();
  const access = await apiRequest(`/sections/${sectionId}/access`, { signal });
  contextCheck(access, context);
  const value = access.data;
  if (value?.section_id !== sectionId || value.content_id !== contentId || value.kind !== kind || !["locked", "owner", "purchased"].includes(value.status)) invalid();
  if (value.status === "locked" ? value.content_url !== null : !matchesApiPath(value.content_url, `/api/v1/sections/${sectionId}/content/`)) invalid();
  return value;
}

export async function getAuthorizedSection({
  contentId,
  sectionId,
  kind,
  rect,
  context,
  signal,
}) {
  id(contentId);
  id(sectionId);
  if (!["text", "image_region"].includes(kind)) invalid();
  const value = await checkSectionAccess({ contentId, sectionId, kind, context, signal });
  if (value.status === "locked") {
    if (value.content_url !== null) invalid();
    return { status: "locked" };
  }
  if (!matchesApiPath(value.content_url, `/api/v1/sections/${sectionId}/content/`)) invalid();
  const response = await apiRequest(`/sections/${sectionId}/content`, {
    signal,
  });
  contextCheck(response, context);
  const data = response.data;
  if (
    data?.section_id !== sectionId ||
    data.content_id !== contentId ||
    data.kind !== kind
  )
    invalid();
  if (kind === "text") {
    if (
      !Array.isArray(data.parts) ||
      !data.parts.length ||
      new Set(data.parts.map((part) => part.block_id)).size !== data.parts.length ||
      !data.parts.every(
        (part) => UUID.test(part.block_id || "") && validRuns(part.runs),
      )
    )
      invalid();
    return { status: value.status, parts: data.parts };
  }
  if (
    !matchesApiPath(data.image_url, `/api/v1/sections/${sectionId}/image/`) ||
    data.mime_type !== "image/png" ||
    !data.rect ||
    (rect &&
      ["x", "y", "width", "height"].some(
        (key) => rect[key] !== data.rect[key],
      )) ||
    ![data.rect.x, data.rect.y, data.rect.width, data.rect.height].every(
      Number.isSafeInteger,
    ) ||
    data.rect.x < 0 ||
    data.rect.y < 0 ||
    data.rect.width <= 0 ||
    data.rect.height <= 0
  )
    invalid();
  const image = await apiRequest(`/sections/${sectionId}/image`, {
    signal,
    responseType: "png",
  });
  contextCheck(image, context);
  const dimensions = await pngDimensions(image.data);
  if (
    dimensions.width !== data.rect.width ||
    dimensions.height !== data.rect.height
  )
    invalid();
  return { status: value.status, rect: data.rect, blob: image.data };
}
