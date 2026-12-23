import { apiRequest } from "./client.js";
import { AUTH_ENDPOINTS } from "./endpoints.js";
import { ApiError } from "./errors.js";

let token = null;
let pending = null;
let generation = 0;
export function setCsrfToken(value) {
  generation += 1;
  token = value || null;
  pending = null;
}
export async function getCsrfToken() {
  if (token) return token;
  if (!pending) {
    const started = generation;
    const request = apiRequest(AUTH_ENDPOINTS.csrf)
      .then(({ data }) => {
        if (!data?.csrf_token || typeof data.csrf_token !== "string")
          throw new ApiError("The server did not provide a CSRF token.", {
            code: "INVALID_RESPONSE",
          });
        if (generation === started) token = data.csrf_token;
        return generation === started ? token : getCsrfToken();
      })
      .finally(() => {
        if (pending === request) pending = null;
      });
    pending = request;
  }
  return pending;
}
