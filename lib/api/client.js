import { ApiError } from "./errors.js";
import { beginLoading } from "../loadingProgress.js";

const base = process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1";
export async function apiRequest(path, options) {
  const finish = beginLoading();
  try {
    return await request(path, options);
  } finally {
    finish();
  }
}

async function request(
  path,
  { method = "GET", body, headers, signal, responseType = "json", redirect } = {},
) {
  if (!base.startsWith("/") || base.startsWith("//") || !path.startsWith("/"))
    throw new ApiError("The API base URL must be a same-origin path.");
  const requestHeaders = new Headers(headers);
  if (!["json", "png"].includes(responseType))
    throw new ApiError("Unsupported response type.");
  const multipart = typeof FormData !== "undefined" && body instanceof FormData;
  requestHeaders.set(
    "Accept",
    responseType === "png" ? "image/png" : "application/json",
  );
  if (multipart && requestHeaders.has("Content-Type"))
    throw new ApiError("The browser must set the multipart boundary.");
  if (body !== undefined && !multipart)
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
        ...(redirect ? { redirect } : {}),
        signal,
        ...(body !== undefined
          ? { body: multipart ? body : JSON.stringify(body) }
          : {}),
      },
    );
  } catch (cause) {
    if (cause.name === "AbortError") throw cause;
    throw new ApiError("Unable to reach the server. Please try again.", {
      cause,
      code: "NETWORK_ERROR",
    });
  }
  if (response.ok && responseType === "png") {
    const type = response.headers
      .get("Content-Type")
      ?.split(";")[0]
      .trim()
      .toLowerCase();
    if (type !== "image/png")
      throw new ApiError("The server did not return a PNG image.", {
        code: "INVALID_RESPONSE",
        status: response.status,
      });
    const blob = await response.blob();
    const bytes = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
    if (
      bytes.length !== 8 ||
      ![137, 80, 78, 71, 13, 10, 26, 10].every(
        (byte, index) => bytes[index] === byte,
      )
    )
      throw new ApiError("The server returned an invalid PNG image.", {
        code: "INVALID_RESPONSE",
        status: response.status,
      });
    return { data: blob, headers: response.headers, status: response.status };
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
        retryAfter: response.headers.get("Retry-After"),
      },
    );
  }
  return { data, headers: response.headers, status: response.status };
}
