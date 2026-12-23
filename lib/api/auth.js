import { apiRequest } from "./client.js";
import { getCsrfToken, setCsrfToken } from "./csrf.js";
import { AUTH_ENDPOINTS } from "./endpoints.js";
import { ApiError } from "./errors.js";
export { getCsrfToken } from "./csrf.js";

function contextFrom(headers) {
  const context = headers.get("X-Auth-Context");
  if (!context)
    throw new ApiError("The server did not provide the session context.", {
      code: "INVALID_RESPONSE",
    });
  return context;
}
function validateUser(user) {
  if (!user?.id || !user?.email || !user?.display_name)
    throw new ApiError("The server returned an invalid user.", {
      code: "INVALID_RESPONSE",
    });
  return user;
}
async function authenticate(path, data) {
  const csrf = await getCsrfToken();
  const response = await apiRequest(path, {
    method: "POST",
    body: data,
    headers: { "X-CSRFToken": csrf },
  });
  const user = validateUser(response.data?.user);
  const context = contextFrom(response.headers);
  if (
    !response.data?.csrf_token ||
    typeof response.data.csrf_token !== "string"
  )
    throw new ApiError("The server did not provide a rotated CSRF token.", {
      code: "INVALID_RESPONSE",
    });
  setCsrfToken(response.data.csrf_token);
  return { user, context };
}
export function registerUser({ email, password, display_name }) {
  return authenticate(AUTH_ENDPOINTS.register, {
    email,
    password,
    display_name,
  });
}
export function loginUser({ email, password }) {
  return authenticate(AUTH_ENDPOINTS.login, { email, password });
}
export async function getCurrentUser({ signal } = {}) {
  const response = await apiRequest(AUTH_ENDPOINTS.me, { signal });
  return {
    user: validateUser(response.data),
    context: contextFrom(response.headers),
  };
}
export async function logoutUser(context) {
  if (!context)
    throw new ApiError("Your session must be refreshed before logging out.", {
      code: "AUTH_CONTEXT_REQUIRED",
    });
  const csrf = await getCsrfToken();
  await apiRequest(AUTH_ENDPOINTS.logout, {
    method: "POST",
    headers: { "X-CSRFToken": csrf, "X-Auth-Context": context },
  });
  setCsrfToken(null);
}
