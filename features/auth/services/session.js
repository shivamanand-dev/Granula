import "server-only";

// Replace this boundary with the verified server-side session from the auth provider.
// No client-supplied identity or development flag grants access.
export async function getSession() {
  return null;
}
