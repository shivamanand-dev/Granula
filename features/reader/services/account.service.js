import { apiRequest } from "../../../lib/api/client.js";
import { ApiError } from "../../../lib/api/errors.js";
import { UUID } from "./content.service.js";
import { utcToday } from "../../dashboard/utils/analytics.js";

function invalid() {
  throw new ApiError("The server returned invalid account data.", {
    code: "INVALID_RESPONSE",
  });
}
function metrics(value) {
  return (
    value?.currency === "INR" &&
    [value.earnings_minor, value.paid_unlocks, value.views].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    )
  );
}
async function request(path, { context, signal }) {
  if (!context) invalid();
  const result = await apiRequest(path, { signal });
  if (result.headers.get("X-Auth-Context") !== context)
    throw new ApiError("Your session changed.", {
      code: "AUTH_CONTEXT_CHANGED",
    });
  return result.data;
}
export function dateRangeValid(from, to) {
  if (!from && !to) return true;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(from || "") ||
    !/^\d{4}-\d{2}-\d{2}$/.test(to || "")
  )
    return false;
  const start = Date.parse(`${from}T00:00:00Z`),
    end = Date.parse(`${to}T00:00:00Z`);
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    new Date(start).toISOString().slice(0, 10) === from &&
    new Date(end).toISOString().slice(0, 10) === to &&
    end >= start &&
    to <= utcToday() &&
    end - start < 90 * 86400000
  );
}
export async function getDashboard({ context, signal, from = "", to = "" }) {
  if (!dateRangeValid(from, to))
    throw new ApiError("Select a valid date range of up to 90 days.");
  const query = from ? `?${new URLSearchParams({ from, to })}` : "";
  const data = await request(`/creator/dashboard${query}`, { context, signal });
  if (
    !metrics(data?.lifetime) ||
    !["test", "mock"].includes(data.mode) ||
    !data.trend_from ||
    !data.trend_to ||
    !dateRangeValid(data.trend_from, data.trend_to) ||
    !Array.isArray(data.daily) ||
    data.daily.length > 90 ||
    new Set(data.daily.map((item) => item?.date)).size !== data.daily.length ||
    !data.daily.every(
      (item) =>
        typeof item?.date === "string" &&
        item.date >= data.trend_from &&
        item.date <= data.trend_to &&
        dateRangeValid(item.date, item.date) &&
        [item.views, item.paid_unlocks, item.earnings_minor].every(
          (n) => Number.isSafeInteger(n) && n >= 0,
        ),
    )
  )
    invalid();
  return data;
}
export async function getPerformance({
  context,
  signal,
  page = 1,
  type = "",
  status = "",
}) {
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !["", "blog", "image"].includes(type) ||
    !["", "draft", "published", "unpublished"].includes(status)
  )
    invalid();
  const params = new URLSearchParams({ page: String(page), page_size: "20" });
  if (type) params.set("type", type);
  if (status) params.set("status", status);
  const data = await request(`/creator/content-performance?${params}`, {
    context,
    signal,
  });
  if (
    data?.page !== page ||
    !Number.isSafeInteger(data.count) ||
    data.count < 0 ||
    !Array.isArray(data.results) ||
    !(
      data.previous_page === null ||
      (Number.isSafeInteger(data.previous_page) &&
        data.previous_page > 0 &&
        data.previous_page < page)
    ) ||
    !(
      data.next_page === null ||
      (Number.isSafeInteger(data.next_page) && data.next_page > page)
    ) ||
    !data.results.every(
      (item) =>
        UUID.test(item.content_id || "") &&
        typeof item.title === "string" &&
        ["blog", "image"].includes(item.type) &&
        ["draft", "published", "unpublished"].includes(item.status) &&
        ["test", "mock"].includes(item.mode) &&
        metrics(item.metrics),
    ) ||
    new Set(data.results.map((item) => item.mode)).size > 1
  )
    invalid();
  return data;
}
export async function getPerformanceDetail(contentId, { context, signal }) {
  if (!UUID.test(contentId || "")) invalid();
  const data = await request(`/creator/content-performance/${contentId}`, {
    context,
    signal,
  });
  if (
    data?.content_id !== contentId ||
    typeof data.title !== "string" ||
    !metrics(data.metrics) ||
    !["blog", "image"].includes(data.type) ||
    !["draft", "published", "unpublished"].includes(data.status) ||
    !["test", "mock"].includes(data.mode) ||
    !Array.isArray(data.sections) ||
    !data.sections.every(
      (s) =>
        UUID.test(s.section_id || "") &&
        ["text", "image_region"].includes(s.kind) &&
        s.currency === "INR" &&
        s.mode === data.mode &&
        (s.current_price_minor === null ||
          (Number.isSafeInteger(s.current_price_minor) &&
            s.current_price_minor > 0)) &&
        [s.earnings_minor, s.paid_unlocks].every(
          (n) => Number.isSafeInteger(n) && n >= 0,
        ),
    )
  )
    invalid();
  return data;
}
export async function getTransactions({
  context,
  signal,
  page = 1,
  status = "",
}) {
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    ![
      "",
      "creating",
      "pending",
      "verifying",
      "succeeded",
      "failed",
      "review_required",
    ].includes(status)
  )
    invalid();
  const params = new URLSearchParams({ page: String(page), page_size: "20" });
  if (status) params.set("status", status);
  const data = await request(`/library/transactions?${params}`, {
    context,
    signal,
  });
  if (
    data?.page !== page ||
    !Array.isArray(data.results) ||
    !(data.next_page === null || Number.isSafeInteger(data.next_page)) ||
    !data.results.every(
      (item) =>
        UUID.test(item.id || "") &&
        Number.isSafeInteger(item.amount_minor) &&
        item.amount_minor > 0 &&
        item.currency === "INR" &&
        [
          "creating",
          "pending",
          "verifying",
          "succeeded",
          "failed",
          "review_required",
        ].includes(item.status),
    )
  )
    invalid();
  return data;
}
