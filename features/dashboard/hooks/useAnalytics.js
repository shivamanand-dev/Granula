"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { getCurrentUser } from "@/lib/api/auth";
import {
  getDashboard,
  getPerformance,
  getPerformanceDetail,
} from "@/features/reader/services/account.service";

export function useAnalytics(kind, options = {}, enabled = true) {
  const { user, authContext, status } = useAuth();
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const {
    from = "",
    to = "",
    page = 1,
    type = "",
    status: contentStatus = "",
    contentId = "",
  } = options;
  const key = `${kind}|${user?.id}|${authContext}|${from}|${to}|${page}|${type}|${contentStatus}|${contentId}|${retry}`;
  useEffect(() => {
    if (!enabled || status !== "authenticated" || !user?.id || !authContext)
      return;
    const controller = new AbortController();
    async function load() {
      try {
        const session = await getCurrentUser({ signal: controller.signal });
        if (session.user.id !== user.id || session.context !== authContext)
          throw new Error("Session changed.");
        const common = { context: session.context, signal: controller.signal };
        const data =
          kind === "dashboard"
            ? await getDashboard({ ...common, from, to })
            : kind === "performance"
              ? await getPerformance({
                  ...common,
                  page,
                  type,
                  status: contentStatus,
                })
              : await getPerformanceDetail(contentId, common);
        if (!controller.signal.aborted) setResult({ key, data, error: null });
      } catch (error) {
        if (!controller.signal.aborted)
          setResult({
            key,
            data: null,
            error:
              error.status === 401
                ? "Your session has expired. Please sign in again."
                : error.status === 429
                  ? "Too many requests. Please wait and try again."
                  : "Unable to load this data. Please try again.",
          });
      }
    }
    load();
    return () => controller.abort();
  }, [
    kind,
    enabled,
    status,
    user?.id,
    authContext,
    key,
    from,
    to,
    page,
    type,
    contentStatus,
    contentId,
  ]);
  return {
    data: result?.key === key ? result.data : null,
    error: result?.key === key ? result.error : null,
    loading: enabled && result?.key !== key,
    retry: () => setRetry((value) => value + 1),
  };
}
