import { ApiError } from "./errors.js";

const base = process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1";
export async function apiRequest(
  path,
  { method = "GET", body, headers, signal } = {},
) {
  if (!base.startsWith("/") || base.startsWith("//") || !path.startsWith("/"))
    throw new ApiError("The API base URL must be a same-origin path.");
  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", "application/json");
  if (body !== undefined)
    requestHeaders.set("Content-Type", "application/json");
  let response;
  try {
    response = await fetch(
      `${base.replace(/\/+$/, "")}${path.replace(/\/+$/, "")}`,
      {
        method,
        headers: requestHeaders,
        credentials: "include",
        cache: "no-store",
        signal,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      },
    );
  } catch (cause) {
    if (cause.name === "AbortError") throw cause;
    throw new ApiError("Unable to reach the server. Please try again.", {
      cause,
      code: "NETWORK_ERROR",
    });
  }
  let data = null;
  if (response.status !== 204) {
    const text = await response.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        if (response.ok)
          throw new ApiError("The server returned an invalid response.", {
            status: response.status,
            code: "INVALID_RESPONSE",
          });
      }
    }
  }
  if (!response.ok) {
    const error = data?.error;
    throw new ApiError(
      error?.message || `Request failed (${response.status}).`,
      {
        status: response.status,
        code: error?.code,
        details: error?.details,
        requestId: error?.request_id || response.headers.get("X-Request-ID"),
      },
    );
  }
  return { data, headers: response.headers, status: response.status };
}
