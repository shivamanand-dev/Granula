import { apiRequest } from "../../../lib/api/client.js";
import { ApiError } from "../../../lib/api/errors.js";

// The list contracts have no search or ordering parameters. Read every page
// before sorting or reporting aggregate counts; never follow arbitrary URLs.
export async function fetchLibraryRecords(view, { context, signal } = {}) {
  if (!context || !["publications", "purchases"].includes(view))
    throw new ApiError("Restore your session before loading your library.");
  const path =
    view === "publications" ? "/studio/contents" : "/library/purchases";
  const records = [];
  const pages = new Set();
  let page = 1;
  while (page !== null) {
    if (pages.has(page)) throw new ApiError("Invalid library pagination.");
    pages.add(page);
    const query = new URLSearchParams({ page: String(page), page_size: "100" });
    if (view === "publications") query.set("status", "published");
    const response = await apiRequest(`${path}?${query}`, { signal });
    if (response.headers.get("X-Auth-Context") !== context)
      throw new ApiError("Your session changed. Please reload your library.", {
        code: "AUTH_CONTEXT_CHANGED",
      });
    const data = response.data;
    if (
      !Array.isArray(data?.results) ||
      data.page !== page ||
      !(
        data.next_page === null ||
        (Number.isSafeInteger(data.next_page) && data.next_page > page)
      )
    )
      throw new ApiError("The server returned an invalid library page.", {
        code: "INVALID_RESPONSE",
      });
    records.push(...data.results);
    page = data.next_page;
  }
  return records;
}
