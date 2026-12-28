import { matchesApiPath } from "../../../lib/api/mediaPath.js";
import { apiRequest } from "../../../lib/api/client.js";
import { ApiError } from "../../../lib/api/errors.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function safePublicPreviewPath(card) {
  if (card?.type !== "image" || !UUID.test(card.id || "")) return null;
  const path = `/api/v1/content/${card.id}/preview-image/`;
  return matchesApiPath(card.preview_url, path) ? card.preview_url : null;
}

export function buildExplorePath({
  type = "all",
  category = "all",
  query = "",
  page = 1,
  pageSize = 20,
} = {}) {
  if (
    !["all", "blog", "image"].includes(type) ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 100 ||
    typeof query !== "string" ||
    query.length > 100 ||
    (category !== "all" &&
      (typeof category !== "string" ||
        category.length > 48 ||
        !SLUG.test(category)))
  )
    throw new ApiError("Invalid discovery filters.", {
      code: "INVALID_REQUEST",
    });
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  if (type !== "all") params.set("type", type);
  if (category !== "all") params.set("category", category);
  if (query.trim()) params.set("q", query.trim());
  return `/content/?${params}`;
}

function validCard(card) {
  return (
    card &&
    UUID.test(card.id || "") &&
    ["blog", "image"].includes(card.type) &&
    UUID.test(card.creator?.id || "") &&
    typeof card.creator?.display_name === "string" &&
    card.creator.display_name.length > 0 &&
    typeof card.creator.bio === "string" &&
    typeof card.title === "string" &&
    card.title.length > 0 &&
    card.title.length <= 160 &&
    typeof card.description === "string" &&
    card.description.length <= 1000 &&
    (card.category === null ||
      (typeof card.category === "string" &&
        card.category.length <= 48 &&
        SLUG.test(card.category))) &&
    typeof card.published_at === "string" &&
    Number.isFinite(Date.parse(card.published_at)) &&
    Number.isSafeInteger(card.premium_section_count) &&
    card.premium_section_count >= 0 &&
    (card.type === "blog"
      ? card.preview_url === null
      : typeof card.preview_url === "string")
  );
}

export function validatePublicPage(data, requestedPage) {
  if (
    !data ||
    !Number.isSafeInteger(data.count) ||
    data.count < 0 ||
    data.page !== requestedPage ||
    !Number.isSafeInteger(data.page_size) ||
    data.page_size < 1 ||
    data.page_size > 100 ||
    !(
      data.next_page === null ||
      (Number.isSafeInteger(data.next_page) && data.next_page > data.page)
    ) ||
    !(
      data.previous_page === null ||
      (Number.isSafeInteger(data.previous_page) &&
        data.previous_page > 0 &&
        data.previous_page < data.page)
    ) ||
    typeof data.login_required_for_more !== "boolean" ||
    (data.login_required_for_more &&
      (data.next_page !== null || data.count !== 10)) ||
    !Array.isArray(data.results) ||
    data.results.length > data.page_size ||
    !data.results.every(validCard)
  )
    throw new ApiError("The server returned an invalid discovery page.", {
      code: "INVALID_RESPONSE",
    });
  return data;
}

export async function listPublished(filters, { signal } = {}) {
  const page = filters.page ?? 1;
  const path = buildExplorePath(filters);
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 15000);
  try {
    const response = await apiRequest(path, { signal: controller.signal });
    const data = validatePublicPage(response.data, page);
    return { count: data.count, page: data.page, page_size: data.page_size, next_page: data.next_page, previous_page: data.previous_page, login_required_for_more: data.login_required_for_more, results: data.results.map((card) => ({ id: card.id, creator: { id: card.creator.id, display_name: card.creator.display_name, bio: card.creator.bio }, type: card.type, title: card.title, description: card.description, category: card.category, published_at: card.published_at, premium_section_count: card.premium_section_count, preview_url: card.preview_url })) };
  } catch (error) {
    if (timedOut)
      throw new ApiError("The request timed out. Please try again.", {
        code: "TIMEOUT",
      });
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export async function getPublicPreview(card, { signal } = {}) {
  if (!safePublicPreviewPath(card))
    throw new ApiError("Invalid public preview URL.", {
      code: "INVALID_RESPONSE",
    });
  const response = await apiRequest(`/content/${card.id}/preview-image`, {
    signal,
    responseType: "png",
  });
  return response.data;
}

export function appendUniquePosts(previous, next) {
  const ids = new Set(previous.map((post) => post.id));
  return [
    ...previous,
    ...next.filter((post) => {
      if (ids.has(post.id)) return false;
      ids.add(post.id);
      return true;
    }),
  ];
}
