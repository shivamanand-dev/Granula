import test from "node:test";
import assert from "node:assert/strict";
import { apiRequest } from "../../../lib/api/client.js";
import { getCsrfToken, setCsrfToken } from "../../../lib/api/csrf.js";
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from "../../../lib/api/auth.js";
import nextConfig from "../../../next.config.mjs";

const user = { id: "user-1", display_name: "Asha", email: "asha@example.test" };
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });

test("rewrite forwards slashless API paths to a slash-terminated backend", async () => {
  const [rule] = await nextConfig.rewrites();
  assert.equal(rule.source, "/api/v1/:path*");
  assert.match(rule.destination, /\/api\/v1\/:path\*\/$/);
});

test("CSRF initialization is shared by concurrent callers", async () => {
  setCsrfToken(null);
  let count = 0;
  globalThis.fetch = async (url, options) => {
    count += 1;
    assert.equal(url, "/api/v1/auth/csrf");
    assert.equal(options.credentials, "include");
    assert.equal(options.cache, "no-store");
    return json({ csrf_token: "csrf-initial" });
  };
  assert.deepEqual(await Promise.all([getCsrfToken(), getCsrfToken()]), [
    "csrf-initial",
    "csrf-initial",
  ]);
  assert.equal(count, 1);
});

test("register sends documented fields and login token rotates for logout", async () => {
  setCsrfToken(null);
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/csrf")) return json({ csrf_token: "initial" });
    if (url.endsWith("/register"))
      return json({ user, csrf_token: "rotated" }, 201, {
        "X-Auth-Context": "context-1",
      });
    return new Response(null, { status: 204 });
  };
  const session = await registerUser({
    email: user.email,
    password: "secret",
    display_name: user.display_name,
    ignored: true,
  });
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    email: user.email,
    password: "secret",
    display_name: "Asha",
  });
  assert.equal(calls[1].options.headers.get("X-CSRFToken"), "initial");
  await logoutUser(session.context);
  assert.equal(calls[2].options.headers.get("X-CSRFToken"), "rotated");
  assert.equal(calls[2].options.headers.get("X-Auth-Context"), "context-1");
  assert.equal(calls[2].options.body, undefined);
});

test("login and session restoration use the documented payloads and context", async () => {
  setCsrfToken("initial");
  globalThis.fetch = async (url, options) => {
    if (url.endsWith("/login")) {
      assert.deepEqual(JSON.parse(options.body), {
        email: user.email,
        password: "secret",
      });
      return json({ user, csrf_token: "rotated" }, 200, {
        "X-Auth-Context": "context-2",
      });
    }
    return json(user, 200, { "X-Auth-Context": "context-2" });
  };
  assert.equal(
    (await loginUser({ email: user.email, password: "secret" })).context,
    "context-2",
  );
  assert.deepEqual((await getCurrentUser()).user, user);
});

test("backend errors preserve details, request ID and status", async () => {
  globalThis.fetch = async () =>
    json(
      {
        error: {
          code: "INVALID_REQUEST",
          message: "Invalid email",
          details: [{ field: "/email", message: "Invalid email" }],
          request_id: "req-1",
        },
      },
      400,
    );
  await assert.rejects(
    apiRequest("/auth/login"),
    (error) =>
      error.status === 400 &&
      error.code === "INVALID_REQUEST" &&
      error.details[0].field === "/email" &&
      error.requestId === "req-1",
  );
});

test("network errors remain distinct from unauthenticated responses", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("offline");
  };
  await assert.rejects(
    getCurrentUser(),
    (error) => error.code === "NETWORK_ERROR" && error.status === 0,
  );
  globalThis.fetch = async () =>
    json({ error: { code: "UNAUTHENTICATED", message: "Sign in" } }, 401);
  await assert.rejects(
    getCurrentUser(),
    (error) => error.code === "UNAUTHENTICATED" && error.status === 401,
  );
});

test("CSRF failures do not replay a state-changing request", async () => {
  setCsrfToken("initial");
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return json(
      { error: { code: "CSRF_FAILED", message: "CSRF failed" } },
      403,
    );
  };
  await assert.rejects(
    loginUser({ email: user.email, password: "secret" }),
    (error) => error.code === "CSRF_FAILED",
  );
  assert.equal(calls, 1);
});

test("request cancellation propagates without becoming a network error", async () => {
  globalThis.fetch = async () => {
    throw new DOMException("Aborted", "AbortError");
  };
  await assert.rejects(
    getCurrentUser({ signal: AbortSignal.abort() }),
    (error) => error.name === "AbortError",
  );
});
