import "server-only";
import { cookies } from "next/headers";

// Feed authorization is checked with Django on the server, never from client state.
export async function getSession() {
  const sessionCookie = (await cookies()).get("sessionid");
  if (!sessionCookie) return null;
  const base = (
    process.env.API_BACKEND_URL || "https://api.granula.online/api/v1"
  ).replace(/\/+$/, "");
  try {
    const response = await fetch(`${base}/auth/me/`, {
      headers: {
        Cookie: `sessionid=${sessionCookie.value}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const user = await response.json();
    return user?.id && response.headers.get("X-Auth-Context") ? { user } : null;
  } catch {
    return null;
  }
}
