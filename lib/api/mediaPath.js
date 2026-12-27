/** Accept only the exact same-origin API path, with an optional final slash. */
export function matchesApiPath(value, expected) {
  if (typeof value !== "string" || typeof expected !== "string" || !value.startsWith("/api/v1/") || value.includes("#")) return false;
  const canonical = (path) => { const [pathname, ...query] = path.split("?"); return `${pathname.replace(/\/$/, "")}${query.length ? `?${query.join("?")}` : ""}`; };
  return canonical(value) === canonical(expected);
}
