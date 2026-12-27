"use client";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";
import { AI_DEPLOYMENT, deploymentAiEnabled, validAiLimits } from "./aiReadiness";
export default function useAiReadiness() {
  const [limits, setLimits] = useState(null);
  const [coordinationAvailable, setCoordinationAvailable] = useState(false);
  useEffect(() => {
    if (!deploymentAiEnabled()) return;
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) setCoordinationAvailable(typeof navigator.locks?.request === "function"); });
    apiRequest("/config", { signal: controller.signal }).then(({ data }) => { if (!controller.signal.aborted && validAiLimits(data)) setLimits(data); }).catch(() => {});
    return () => controller.abort();
  }, []);
  return { backendReady: AI_DEPLOYMENT.backendConfirmed, ownerAuthorized: AI_DEPLOYMENT.ownerAuthorized && AI_DEPLOYMENT.enabled && coordinationAvailable, limits };
}
