export function dashboardAccess(status, user) {
  if (status === "loading") return "loading";
  if (status === "error") return "error";
  return status === "authenticated" && user?.id ? "ready" : "guest";
}
