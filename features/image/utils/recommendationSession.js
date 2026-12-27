export function createReviewSession(analysis) {
  return { originalOutcome: analysis.outcome ?? (analysis.recommendations.length ? "recommended" : "empty"), originalCount: analysis.recommendations.length, pendingIds: analysis.recommendations.map((item) => item.id), acceptedIds: [], dismissedIds: [], invalidatedIds: [], state: "active" };
}
export function dismissReviewItem(session, id) {
  if (!session || !session.pendingIds.includes(id)) return session;
  return { ...session, pendingIds: session.pendingIds.filter((item) => item !== id), dismissedIds: [...session.dismissedIds, id] };
}
export function confirmReviewAcceptance(session, id, remaining) {
  if (!session || !session.pendingIds.includes(id)) return session;
  const remainingIds = new Set(remaining.map((item) => item.id));
  return { ...session, pendingIds: session.pendingIds.filter((item) => item !== id && remainingIds.has(item)), acceptedIds: [...session.acceptedIds, id], invalidatedIds: [...session.invalidatedIds, ...session.pendingIds.filter((item) => item !== id && !remainingIds.has(item))] };
}
export function reviewStatus(session, stale = false) {
  if (!session) return "none";
  if (session.state === "failed") return "failed";
  if (stale) return "stale";
  if (session.originalOutcome === "insufficient_source") return "insufficient_source";
  if (session.originalCount === 0 && session.originalOutcome === "empty") return "empty";
  if (session.pendingIds.length) return "pending";
  if (session.acceptedIds.length === session.originalCount) return "all-accepted";
  if (session.dismissedIds.length === session.originalCount) return "all-dismissed";
  return "mixed-review";
}
