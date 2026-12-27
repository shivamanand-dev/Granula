"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import AIConfirmation from "@/features/wallet/AIConfirmation";
import useAiReadiness from "@/features/wallet/useAiReadiness";
import { reconcileAcceptedRecommendation } from "../utils/reconcileRecommendations";
import { createReviewSession, dismissReviewItem, confirmReviewAcceptance } from "../utils/recommendationSession";
import { createAnalysisIntent, analyzeContent, analysisErrorMessage, validateSharedAnalysis, retireSettledAnalysis, markAnalysisResponseHandled } from "@/features/wallet/ai.service";
import {
  ArrowLeft,
  Hand,
  Maximize2,
  Minus,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react";
import { getCurrentUser } from "@/lib/api/auth";
import {
  createSection,
  deleteSection,
  getOwnedImage,
  getOwnerOriginal,
  updateMetadata,
  updateSection,
  getImagePreview,
  getSafePreviewImage,
  publishImage,
  unpublishImage,
} from "../services/image.service";
import { publicationIssues } from "../utils/publicationValidation";
import { editorCapabilities } from "../utils/editorCapabilities";
import ConsumerPreview from "./ConsumerPreview";
import LifecycleDialog from "./LifecycleDialog";
import DismissibleNotice from "./DismissibleNotice";
import FloatingNotice from "@/components/ui/FloatingNotice";
import {
  clearUploadRecovery,
  readUploadRecovery,
} from "../services/uploadRecovery";
import {
  advanceHistory,
  emptyServerHistory,
  historyFromSnapshots,
  planHistory,
  resolveHistoryResult,
} from "../state/serverHistory";
import { canReapplyIntent } from "../state/conflictRecovery";
import ImageCanvas from "./ImageCanvas";
import BlurTools from "./BlurTools";
import RegionSidebar from "./RegionSidebar";
import AIRecommendationsPanel from "./AIRecommendationsPanel";
import {
  aiAvailable,
} from "../services/aiAnalysis.service";
import {
  recommendationSectionPayload,
} from "../utils/recommendationValidation";

function Tool({ label, icon: Icon, disabled, active, onClick }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={17} aria-hidden="true" />
    </button>
  );
}

export default function ServerImageEditor({ user, contentId }) {
  const [content, setContent] = useState(null);
  const [source, setSource] = useState(null);
  const [metadata, setMetadata] = useState({
    title: "",
    description: "",
    category: "",
  });
  const [selected, setSelected] = useState(null);
  const [tool, setTool] = useState("lock");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [sidebar, setSidebar] = useState(true);
  const [ai, setAi] = useState(false);
  const [aiConfirmation, setAiConfirmation] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [reviewSession, setReviewSession] = useState(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [analysisRateLimited, setAnalysisRateLimited] = useState(false);
  const analysisRetryTimer = useRef(null);
  const [selectedAI, setSelectedAI] = useState(null);
  const [adjustingAI, setAdjustingAI] = useState(null);
  const adjustmentOriginal = useRef(null);
  const analysisController = useRef(null);
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [previewRevision, setPreviewRevision] = useState(null);
  const [pendingRegionInput, setPendingRegionInput] = useState(false);
  const [lifecycleAction, setLifecycleAction] = useState(null);
  const [history, setHistory] = useState(emptyServerHistory);
  const [conflict, setConflict] = useState(null);
  const historyRef = useRef(history);
  const [status, setStatus] = useState("Loading...");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const mounted = useRef(true);
  const active = useRef(false);
  const snapshot = useRef(null);
  const context = useRef(null);
  const controller = useRef(null);
  const previewVersion = useRef(0);
  const regions =
    content?.sections.map((section) => ({
      localId: section.id,
      selection: section.selection,
      price_minor: section.price_minor,
    })) || [];
  const geometryEditable =
    !!content &&
    editorCapabilities({
      status: content.status,
      firstPublishedAt: content.first_published_at,
    }).geometry;
  const currentAnalysis =
    analysis?.revision === content?.revision ? analysis : null;
  const aiReadiness = useAiReadiness();
  const aiReady = aiAvailable(aiReadiness);
  const canAnalyze =
    !!source &&
    !!content &&
    geometryEditable &&
    status === "Saved" &&
    !busy &&
    !conflict &&
    !pendingRegionInput &&
    !preview;

  useEffect(
    () => () => {
      analysisController.current?.abort();
      analysisController.current = null;
    },
    [contentId, content?.revision, user.id],
  );
  useEffect(() => () => clearTimeout(analysisRetryTimer.current), []);

  async function startAnalysis() {
    if (
      !aiReady ||
      !canAnalyze ||
      analysisRateLimited ||
      analysisController.current
    )
      return;
    const abort = new AbortController();
    analysisController.current = abort;
    setAnalysisLoading(true);
    setAnalysisError("");
    setAnalysis(null);
    setReviewSession(null);
    try {
      const intent = createAnalysisIntent({ contentId: content.id, revision: content.revision, userId: user.id, context: context.current });
      const result = await analyzeContent({ intent, content, limits: aiReadiness.limits, consent: true });
      if (
        !abort.signal.aborted &&
        mounted.current &&
        snapshot.current?.revision === result.revision
      ) {
        setAnalysis(result);
        setReviewSession(createReviewSession(result));
        if (result.outcome !== "insufficient_source") {
          try {
            const withLock = navigator.locks?.request ? (name, action) => navigator.locks.request(name, { mode: "exclusive" }, action) : undefined;
            await markAnalysisResponseHandled({ storage: localStorage, intent, withLock, verifySession: getCurrentUser });
            await retireSettledAnalysis({ storage: localStorage, userId: user.id, context: intent.context, expectedIntent: intent, responseHandled: true, verifySession: getCurrentUser, withLock });
          } catch {
            if (mounted.current) setAnalysisError("Recommendations are ready. Billing is not yet confirmed; review wallet usage before another analysis.");
          }
        }
      }
    } catch (problem) {
      if (mounted.current && !abort.signal.aborted) {
        if (problem.status === 401 || problem.code === "AUTH_CONTEXT_CHANGED") {
          controller.current?.abort();
          snapshot.current = null;
          context.current = null;
          previewVersion.current += 1;
          setPreview(null);
          setSource(null);
          setContent(null);
          setAnalysis(null);
          setStatus("Session expired");
          setError(
            "Your session changed or expired. Sign in again to access this draft.",
          );
        } else if (
          problem.status === 412 ||
          problem.code === "STALE_REVISION"
        ) {
          setAnalysis(null);
          setStatus("Synchronization required");
          setError(
            "Your image has changed. Reload the server draft before continuing.",
          );
        } else {
          if (
            (problem.status === 429 || problem.status === 503) &&
            Number.isSafeInteger(problem.retryAfter) &&
            problem.retryAfter > 0
          ) {
            setAnalysisRateLimited(true);
            clearTimeout(analysisRetryTimer.current);
            analysisRetryTimer.current = setTimeout(
              () => setAnalysisRateLimited(false),
              Math.min(problem.retryAfter * 1000, 2147483647),
            );
            setAnalysisError(
              `AI is temporarily unavailable. Try again after ${problem.retryAfter} seconds, or select regions manually.`,
            );
          } else
            setAnalysisError(
              analysisErrorMessage(problem),
            );
        }
      }
    } finally {
      if (analysisController.current === abort)
        analysisController.current = null;
      if (mounted.current) setAnalysisLoading(false);
    }
  }
  function updateRecommendation(id, rect, price) {
    if (!currentAnalysis || !canAnalyze || !aiReady)
      throw new Error("This recommendation is no longer available.");
    const next = {
      ...currentAnalysis,
      recommendations: currentAnalysis.recommendations.map((item) =>
        item.id === id
          ? {
              ...item,
              selection: { kind: "image_region", rect },
              suggested_price_minor: price,
            }
          : item,
      ),
    };
    validateSharedAnalysis(next, content, aiReadiness.limits);
    setAnalysis(next);
  }
  async function acceptRecommendation(item, name) {
    if (
      !aiReady ||
      !canAnalyze ||
      !currentAnalysis ||
      snapshot.current?.revision !== currentAnalysis.revision
    )
      return;
    try {
      validateSharedAnalysis(
        { ...currentAnalysis, outcome: "recommended", recommendations: [item] },
        snapshot.current,
        aiReadiness.limits,
      );
      const before = snapshot.current;
      const body = recommendationSectionPayload(item, name);
      const confirmed = await persist((options) =>
        createSection(contentId, body, options), null, null, { kind: "create", body },
      );
      if (!confirmed || !mounted.current) { setAnalysis(null); if (mounted.current) setReviewSession((current) => current && ({ ...current, state: "failed" })); return; }
      const reconciled = reconcileAcceptedRecommendation(currentAnalysis, item, before, confirmed.next, confirmed.result.section?.id);
      setAnalysis(reconciled);
      if (reconciled) setReviewSession((current) => confirmReviewAcceptance(current, item.id, reconciled.recommendations));
      else setReviewSession((current) => current && ({ ...current, state: "failed" }));
      if (!reconciled) setAnalysisError("The saved image changed unexpectedly. Reload before reviewing suggestions.");
    } catch {
      setAnalysisError(
        "This recommendation is invalid or overlaps an existing region. Adjust it before accepting.",
      );
    }
  }

  useEffect(
    () => () => {
      if (source?.url) URL.revokeObjectURL(source.url);
    },
    [source],
  );
  useEffect(
    () => () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  useEffect(() => {
    mounted.current = true;
    const abort = new AbortController();
    controller.current = abort;
    async function load() {
      try {
        const session = await getCurrentUser({ signal: abort.signal });
        if (session.user.id !== user.id)
          throw new Error("Your account changed. Reload the editor.");
        const data = await getOwnedImage(contentId, {
          context: session.context,
          signal: abort.signal,
        });
        const blob = await getOwnerOriginal(contentId, {
          context: session.context,
          revision: data.revision,
          signal: abort.signal,
        });
        const url = URL.createObjectURL(blob);
        try {
          const image = new window.Image();
          image.src = url;
          await image.decode();
          if (
            abort.signal.aborted ||
            image.naturalWidth !== data.image.width ||
            image.naturalHeight !== data.image.height
          )
            throw new Error("The canonical image dimensions do not match.");
          snapshot.current = data;
          context.current = session.context;
          setContent(data);
          setSource({
            url,
            width: data.image.width,
            height: data.image.height,
            file: blob,
          });
          setMetadata({
            title: data.title,
            description: data.description,
            category: data.category || "",
          });
          setStatus("Saved");
          setBusy(false);
          setError("");
          try {
            if (
              readUploadRecovery(window.localStorage, user.id)?.contentId ===
              contentId
            )
              clearUploadRecovery(window.localStorage, user.id);
          } catch {
            /* The draft is still usable if recovery storage is unavailable. */
          }
        } catch (problem) {
          URL.revokeObjectURL(url);
          throw problem;
        }
      } catch (problem) {
        if (!abort.signal.aborted) {
          setStatus("Load failed");
          setBusy(false);
          setError(problem.message || "Unable to load the image.");
        }
      }
    }
    load();
    return () => {
      mounted.current = false;
      active.current = false;
      previewVersion.current += 1;
      abort.abort();
    };
  }, [contentId, retry, user.id]);

  const persist = useCallback(
    async (
      operation,
      targetStatus = null,
      historyAction = null,
      intent = null,
    ) => {
      if (
        active.current ||
        !snapshot.current ||
        !context.current ||
        !controller.current
      )
        return;
      const requestController = controller.current;
      const expectedContext = context.current;
      const isCurrent = () =>
        mounted.current &&
        controller.current === requestController &&
        !requestController.signal.aborted;
      active.current = true;
      setBusy(true);
      setStatus("Saving...");
      setError("");
      setNotice("");
      const before = snapshot.current;
      try {
        const session = await getCurrentUser({
          signal: requestController.signal,
        });
        if (!isCurrent()) return;
        if (
          session.user.id !== user.id ||
          session.context !== expectedContext
        ) {
          const changed = new Error("Your session changed. Sign in again.");
          changed.code = "AUTH_CONTEXT_CHANGED";
          throw changed;
        }
        const options = {
          context: expectedContext,
          revision: before.revision,
          signal: requestController.signal,
        };
        const result = await operation(options);
        if (!isCurrent()) return;
        const next = await getOwnedImage(contentId, {
          context: expectedContext,
          signal: requestController.signal,
        });
        if (!isCurrent()) return;
        if (targetStatus && next.status !== targetStatus)
          throw new Error("The server did not confirm the requested status.");
        if (!targetStatus) {
          let updatedHistory = historyRef.current;
          if (next.revision !== result.revision) {
            updatedHistory = emptyServerHistory();
            setNotice(
              "History was cleared because the server changed again. Review the latest version.",
            );
          } else if (historyAction) {
            try {
              const newId = resolveHistoryResult(
                historyAction.plan,
                before,
                next,
              );
              updatedHistory = advanceHistory(
                updatedHistory,
                historyAction.direction,
                historyAction.plan.id,
                newId,
              );
            } catch {
              updatedHistory = emptyServerHistory();
              setNotice(
                "History was cleared because the confirmed change could not be reconciled.",
              );
            }
          } else {
            const entry = historyFromSnapshots(before, next);
            if (entry)
              updatedHistory = {
                undo: [...updatedHistory.undo, entry],
                redo: [],
              };
            else if (
              JSON.stringify(before.sections) !== JSON.stringify(next.sections)
            ) {
              updatedHistory = emptyServerHistory();
              setNotice(
                "History was cleared because the server returned additional changes.",
              );
            }
          }
          historyRef.current = updatedHistory;
          setHistory(updatedHistory);
        }
        snapshot.current = next;
        setContent(next);
        setMetadata({
          title: next.title,
          description: next.description,
          category: next.category || "",
        });
        setStatus("Saved");
        previewVersion.current += 1;
        setPreviewRevision(null);
        setPreview(null);
        if (targetStatus) {
          setLifecycleAction(null);
          setNotice(
            targetStatus === "published"
              ? "The server confirmed this image is published."
              : "The server confirmed this image is unpublished.",
          );
        }
        return { next, result };
      } catch (problem) {
        if (!isCurrent()) return;
        if (
          !targetStatus &&
          (problem.status === 412 ||
            (problem.status === 404 && intent) ||
            !problem.status ||
            problem.status >= 500)
        ) {
          try {
            const latest = await getOwnedImage(contentId, {
              context: expectedContext,
              signal: requestController.signal,
            });
            if (!isCurrent()) return false;
            snapshot.current = latest;
            setContent(latest);
            setMetadata({
              title: latest.title,
              description: latest.description,
              category: latest.category || "",
            });
            setPendingRegionInput(false);
            setPreviewRevision(null);
            setPreview(null);
            setStatus("Saved");
            const uncertain = problem.status !== 412 && problem.status !== 404;
            if (uncertain) {
              historyRef.current = emptyServerHistory();
              setHistory(historyRef.current);
            }
            if (intent) setConflict({ before, intent, uncertain });
            setNotice(
              uncertain
                ? "The outcome is uncertain. Review the latest server state before continuing."
                : intent
                  ? "The server changed. Review your attempted change below."
                  : "The server changed. History was not applied; review the latest version.",
            );
            return false;
          } catch (recoveryProblem) {
            if (!isCurrent()) return false;
            if (
              recoveryProblem.status === 401 ||
              recoveryProblem.code === "AUTH_CONTEXT_CHANGED" ||
              recoveryProblem.code === "AUTH_CONTEXT_REQUIRED"
            ) {
              controller.current?.abort();
              snapshot.current = null;
              context.current = null;
              previewVersion.current += 1;
              setPreview(null);
              setSource(null);
              setContent(null);
              setStatus("Session expired");
              setError(
                "Your session changed or expired. Sign in again to access this draft.",
              );
              return false;
            }
          }
        }
        if (
          problem.status === 401 ||
          problem.code === "AUTH_CONTEXT_CHANGED" ||
          problem.code === "AUTH_CONTEXT_REQUIRED"
        ) {
          controller.current?.abort();
          snapshot.current = null;
          context.current = null;
          previewVersion.current += 1;
          setPreview(null);
          setSource(null);
          setContent(null);
          setStatus("Session expired");
          setError(
            "Your session changed or expired. Sign in again to access this draft.",
          );
          return;
        }
        if (
          !targetStatus &&
          intent &&
          [400, 403, 409, 422, 429].includes(problem.status)
        ) {
          setStatus(intent.kind === "metadata" ? "Unsaved changes" : "Saved");
          setConflict({ before, intent, reviewOnly: true });
          setError(
            problem.message ||
              "The server could not save this change. Review it and try again.",
          );
          return false;
        }
        if (
          targetStatus &&
          (problem.status === 412 || !problem.status || problem.status >= 500)
        ) {
          try {
            const latest = await getOwnedImage(contentId, {
              context: expectedContext,
              signal: requestController.signal,
            });
            if (!isCurrent()) return;
            snapshot.current = latest;
            setContent(latest);
            setMetadata({
              title: latest.title,
              description: latest.description,
              category: latest.category || "",
            });
            setPreviewRevision(null);
            setPreview(null);
            setLifecycleAction(null);
            setStatus("Saved");
            setError(
              latest.status === targetStatus
                ? "The server confirms the requested status. Review the latest image before continuing."
                : "The image changed or the request outcome was uncertain. Review the latest server state before trying again.",
            );
            return;
          } catch (recoveryProblem) {
            if (!isCurrent()) return;
            if (
              recoveryProblem.status === 401 ||
              recoveryProblem.code === "AUTH_CONTEXT_CHANGED" ||
              recoveryProblem.code === "AUTH_CONTEXT_REQUIRED"
            ) {
              controller.current?.abort();
              snapshot.current = null;
              context.current = null;
              previewVersion.current += 1;
              setPreview(null);
              setSource(null);
              setContent(null);
              setLifecycleAction(null);
              setStatus("Session expired");
              setError(
                "Your session changed or expired. Sign in again to access this draft.",
              );
              return;
            }
            /* Keep the outcome unresolved until a successful reload. */
          }
        }
        setStatus("Synchronization required");
        setError(
          `${problem.message || "Save failed."} Reload the server draft before making further changes; your input may need to be reapplied.`,
        );
      } finally {
        if (isCurrent()) {
          active.current = false;
          setBusy(false);
        }
      }
    },
    [contentId, user.id],
  );

  function historyPlan(direction) {
    const entry = history[direction].at(-1);
    if (!entry || !content) return null;
    try {
      return planHistory(entry, direction, content);
    } catch {
      return null;
    }
  }
  const applyHistory = useCallback(
    (direction) => {
      if (
        status !== "Saved" ||
        busy ||
        pendingRegionInput ||
        preview ||
        !snapshot.current
      )
        return;
      const entry = historyRef.current[direction].at(-1);
      try {
        const plan = planHistory(entry, direction, snapshot.current);
        persist(
          (options) =>
            plan.method === "create"
              ? createSection(contentId, plan.body, options)
              : plan.method === "delete"
                ? deleteSection(contentId, plan.id, options)
                : updateSection(contentId, plan.id, plan.body, options),
          null,
          { direction, plan },
        );
      } catch (problem) {
        setError(problem.message);
      }
    },
    [status, busy, pendingRegionInput, preview, persist, contentId],
  );
  useEffect(() => {
    function onKey(event) {
      const tag = event.target?.tagName;
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(tag) ||
        event.target?.isContentEditable ||
        event.target?.closest?.("dialog")
      )
        return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        const direction = event.shiftKey ? "redo" : "undo";
        if (!historyRef.current[direction].length) return;
        event.preventDefault();
        applyHistory(direction);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [applyHistory]);

  function commit(kind, rect, sectionId) {
    if (
      !geometryEditable ||
      status !== "Saved" ||
      !snapshot.current ||
      !editorCapabilities({
        status: snapshot.current.status,
        firstPublishedAt: snapshot.current.first_published_at,
      }).geometry
    )
      return;
    if (kind === "draw") {
      const body = {
        selection: { kind: "image_region", rect },
        price_minor: null,
      };
      persist(
        (options) => createSection(contentId, body, options),
        null,
        null,
        { kind: "create", body },
      );
    } else {
      const body = { selection: { kind: "image_region", rect } };
      persist(
        (options) => updateSection(contentId, sectionId, body, options),
        null,
        null,
        { kind: "update", id: sectionId, body },
      );
    }
  }
  function update(id, patch) {
    if (status !== "Saved" || !snapshot.current) return;
    const capabilities = editorCapabilities({
      status: snapshot.current.status,
      firstPublishedAt: snapshot.current.first_published_at,
    });
    const region = regions.find((item) => item.localId === id);
    if (!region) return;
    const body = {};
    if (
      capabilities.geometry &&
      patch.selection &&
      JSON.stringify(patch.selection) !== JSON.stringify(region.selection)
    )
      body.selection = patch.selection;
    if (
      capabilities.price &&
      Object.hasOwn(patch, "price_minor") &&
      (capabilities.geometry || patch.price_minor !== null) &&
      patch.price_minor !== region.price_minor
    )
      body.price_minor = patch.price_minor;
    if (!Object.keys(body).length) return;
    persist(
      (options) => updateSection(contentId, id, body, options),
      null,
      null,
      { kind: "update", id, body },
    );
  }
  function selectRegion(id) {
    if (pendingRegionInput && id !== selected) {
      setError(
        "Apply the current region changes before selecting another region.",
      );
      return;
    }
    setSelected(id);
  }
  async function reapplyConflict() {
    if (
      !conflict ||
      conflict.uncertain ||
      conflict.reviewOnly ||
      !snapshot.current ||
      status !== "Saved" ||
      busy ||
      pendingRegionInput
    )
      return;
    const { intent, before } = conflict;
    if (!canReapplyIntent(intent, before, snapshot.current)) {
      setNotice(
        "The affected fields changed or the region is no longer valid. Review the latest version and make the change manually.",
      );
      return;
    }
    if (
      !window.confirm(
        "Reapply your reviewed change to the latest saved version?",
      )
    )
      return;
    const success = await persist(
      (options) =>
        intent.kind === "metadata"
          ? updateMetadata(contentId, intent.body, options)
          : intent.kind === "create"
            ? createSection(contentId, intent.body, options)
            : intent.kind === "delete"
              ? deleteSection(contentId, intent.id, options)
              : updateSection(contentId, intent.id, intent.body, options),
      null,
      null,
      intent,
    );
    if (success) setConflict(null);
  }
  async function togglePreview() {
    if (preview) {
      setPreview(null);
      return;
    }
    if (!source || busy || status !== "Saved" || pendingRegionInput) {
      setError(
        "Save or resolve pending changes before opening the secure preview.",
      );
      return;
    }
    const version = ++previewVersion.current;
    setBusy(true);
    setPreviewLoading(true);
    try {
      const session = await getCurrentUser({
        signal: controller.current?.signal,
      });
      if (session.user.id !== user.id || session.context !== context.current) {
        const changed = new Error("Your session changed. Sign in again.");
        changed.code = "AUTH_CONTEXT_CHANGED";
        throw changed;
      }
      const current = snapshot.current;
      const metadata = await getImagePreview(current, {
        context: session.context,
        signal: controller.current?.signal,
      });
      const blob = await getSafePreviewImage(contentId, current.revision, {
        context: session.context,
        signal: controller.current?.signal,
      });
      const url = URL.createObjectURL(blob);
      try {
        const image = new window.Image();
        image.src = url;
        await image.decode();
        const verifiedSession = await getCurrentUser({
          signal: controller.current?.signal,
        });
        if (
          verifiedSession.user.id !== user.id ||
          verifiedSession.context !== session.context
        ) {
          const changed = new Error("Your session changed. Sign in again.");
          changed.code = "AUTH_CONTEXT_CHANGED";
          throw changed;
        }
        if (
          !mounted.current ||
          version !== previewVersion.current ||
          snapshot.current?.revision !== current.revision ||
          image.naturalWidth !== metadata.image.width ||
          image.naturalHeight !== metadata.image.height
        )
          throw new Error(
            "The preview is out of date or has invalid dimensions.",
          );
        setPreview({ url, metadata });
        setPreviewRevision(current.revision);
        setError("");
      } catch (problem) {
        URL.revokeObjectURL(url);
        throw problem;
      }
    } catch (problem) {
      if (mounted.current && version === previewVersion.current) {
        setPreviewRevision(null);
        if (problem.status === 401 || problem.code === "AUTH_CONTEXT_CHANGED") {
          controller.current?.abort();
          snapshot.current = null;
          context.current = null;
          setPreview(null);
          setSource(null);
          setContent(null);
          setStatus("Session expired");
          setError(
            "Your session changed or expired. Sign in again to access this draft.",
          );
        } else if (
          problem.status === 409 ||
          problem.code === "STALE_REVISION"
        ) {
          try {
            const latest = await getOwnedImage(contentId, {
              context: context.current,
              signal: controller.current?.signal,
            });
            if (!mounted.current || version !== previewVersion.current) return;
            snapshot.current = latest;
            setContent(latest);
            setMetadata({
              title: latest.title,
              description: latest.description,
              category: latest.category || "",
            });
            setStatus("Saved");
            setNotice(
              "The image changed. The latest version is loaded; open preview again when ready.",
            );
            setError("");
          } catch (recoveryProblem) {
            if (!mounted.current || version !== previewVersion.current) return;
            if (
              recoveryProblem.status === 401 ||
              recoveryProblem.code === "AUTH_CONTEXT_CHANGED"
            ) {
              controller.current?.abort();
              snapshot.current = null;
              context.current = null;
              setPreview(null);
              setSource(null);
              setContent(null);
              setStatus("Session expired");
              setError(
                "Your session changed or expired. Sign in again to access this draft.",
              );
            } else {
              setStatus("Synchronization required");
              setError(
                "The preview is out of date. Reload the server draft before continuing.",
              );
            }
          }
        } else {
          setError(
            problem.message || "The secure preview is unavailable. Try again.",
          );
        }
      }
    } finally {
      if (mounted.current && version === previewVersion.current) {
        setBusy(false);
        setPreviewLoading(false);
      }
    }
  }
  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };
  const locked = busy || status !== "Saved";
  const issues = publicationIssues(content, {
    userId: user.id,
    status,
    busy,
    pendingInput: pendingRegionInput || !!conflict,
    previewRevision,
  });
  return (
    <div className="image-editor">
      <header className="image-header">
        <Link href="/studio" aria-label="Back to studio">
          <ArrowLeft size={18} />
        </Link>
        <strong>{content?.title || "Image editor"}</strong>
        {content && (
          <span className="image-lifecycle-status">{content.status}</span>
        )}
        <span className="image-local-state" role="status">
          {status}
        </span>
        <div className="image-header-actions">
          <button
            type="button"
            className="image-header-button image-header-button--secondary"
            disabled={
              !source ||
              busy ||
              (!preview && (status !== "Saved" || pendingRegionInput))
            }
            onClick={togglePreview}
          >
            {previewLoading
              ? "Loading preview..."
              : preview
                ? "Back to editor"
                : "Preview"}
          </button>
          {content && (
            <button
              type="button"
              className="image-header-button image-header-button--primary"
              disabled={
                busy ||
                (content.status === "published" &&
                  (status !== "Saved" || pendingRegionInput))
              }
              title={
                content.status === "published"
                  ? "Unpublish this image"
                  : "Review publication requirements"
              }
              onClick={() =>
                setLifecycleAction(
                  content.status === "published" ? "unpublish" : "publish",
                )
              }
            >
              {content.status === "published"
                ? "Unpublish"
                : content.status === "unpublished"
                  ? "Republish"
                  : "Publish"}
            </button>
          )}
          <Tool
            label={sidebar ? "Close sidebar" : "Open sidebar"}
            icon={sidebar ? PanelRightClose : PanelRightOpen}
            onClick={() => setSidebar(!sidebar)}
          />
        </div>
      </header>
      <div
        className="image-toolbar"
        role="toolbar"
        aria-label="Image editing tools"
      >
        <Tool
          label="Undo"
          icon={Undo2}
          disabled={
            locked || !!preview || pendingRegionInput || !historyPlan("undo")
          }
          onClick={() => applyHistory("undo")}
        />
        <Tool
          label="Redo"
          icon={Redo2}
          disabled={
            locked || !!preview || pendingRegionInput || !historyPlan("redo")
          }
          onClick={() => applyHistory("redo")}
        />
        <i />
        {[
          ["select", "Select", MousePointer2],
          ["pan", "Pan", Hand],
        ].map(([value, label, Icon]) => (
          <Tool
            key={value}
            label={label}
            icon={Icon}
            active={tool === value}
            disabled={!source || locked || !!preview}
            onClick={() => setTool(value)}
          />
        ))}
        <Tool
          label="Delete selected region"
          icon={Trash2}
          disabled={
            !selected ||
            !geometryEditable ||
            locked ||
            !!preview ||
            pendingRegionInput
          }
          onClick={() => {
            if (
              !snapshot.current ||
              !editorCapabilities({
                status: snapshot.current.status,
                firstPublishedAt: snapshot.current.first_published_at,
              }).deleteRegion ||
              status !== "Saved" ||
              pendingRegionInput
            )
              return;
            if (window.confirm("Delete this region?"))
              persist(
                (options) => deleteSection(contentId, selected, options),
                null,
                null,
                { kind: "delete", id: selected },
              );
          }}
        />
        <i />
        <button type="button" className="image-blur-tool" onClick={() => setAiConfirmation(true)}>AI pricing</button>
        <BlurTools
          aiUnavailable={!aiReady}
          manualActive={tool === "lock"}
          manualDisabled={!source || locked || !!preview || !geometryEditable}
          onManual={() => {
            setTool("lock");
            setAi(false);
          }}
          aiOpen={ai}
          onAi={() => {
            setSidebar(true);
            setAi((current) => !current);
          }}
        />
        <i />
        <Tool
          label="Zoom out"
          icon={Minus}
          disabled={!source}
          onClick={() => setZoom((value) => Math.max(0.25, value - 0.25))}
        />
        <span>{Math.round(zoom * 100)}%</span>
        <Tool
          label="Zoom in"
          icon={Plus}
          disabled={!source}
          onClick={() => setZoom((value) => Math.min(4, value + 0.25))}
        />
        <Tool
          label="Fit to workspace"
          icon={Maximize2}
          disabled={!source}
          onClick={resetView}
        />
      </div>
      {content?.first_published_at && (
        <DismissibleNotice hidden={!!preview}>
          Region selections and image details are locked after first
          publication. You can still update their prices.
        </DismissibleNotice>
      )}
      {conflict && !preview && (
        <section className="image-conflict" aria-label="Change needing review">
          <strong>
            {conflict.uncertain
              ? "Review an uncertain change"
              : "Review your change"}
          </strong>
          <p>
            {conflict.uncertain
              ? "The server may have applied this change. Inspect the latest saved image; it will not be repeated automatically."
              : "The server changed in another session. Your attempted change is preserved below."}
          </p>
          <details>
            <summary>Show my attempted change</summary>
            <pre>
              {JSON.stringify(
                conflict.intent.body || {
                  operation: conflict.intent.kind,
                  section: conflict.intent.id,
                },
                null,
                2,
              )}
            </pre>
          </details>
          {!conflict.uncertain && !conflict.reviewOnly && (
            <button
              type="button"
              disabled={
                busy ||
                status !== "Saved" ||
                pendingRegionInput ||
                !canReapplyIntent(conflict.intent, conflict.before, content)
              }
              onClick={reapplyConflict}
            >
              Reapply my change
            </button>
          )}
          {!conflict.uncertain &&
            (conflict.reviewOnly ||
              !canReapplyIntent(conflict.intent, conflict.before, content)) && (
              <p>
                The server could not apply this change or the affected region
                changed. Review the latest version and apply changes manually.
              </p>
            )}
          <button type="button" onClick={() => setConflict(null)}>
            Dismiss
          </button>
        </section>
      )}
      <main className="image-workspace">
        {preview ? (
          <ConsumerPreview
            preview={preview.metadata}
            url={preview.url}
            onClose={() => setPreview(null)}
          />
        ) : source && content ? (
          <div className="image-stage-container" inert={locked}>
            <ImageCanvas
              source={source}
              regions={regions}
              selected={selected}
              setSelected={selectRegion}
              tool={geometryEditable ? tool : "pan"}
              zoom={zoom}
              pan={pan}
              setPan={setPan}
              preview={!!preview}
              commit={commit}
              setError={setError}
              recommendations={
                ai && !preview ? currentAnalysis?.recommendations || [] : []
              }
              selectedRecommendation={selectedAI}
              onRecommendationSelect={(id) => {
                setSelectedAI(id);
                setTool("select");
              }}
              adjustingRecommendation={adjustingAI}
              onRecommendationGeometryChange={(id, rect) => {
                const item = currentAnalysis?.recommendations.find(
                  (candidate) => candidate.id === id,
                );
                try {
                  if (item)
                    updateRecommendation(id, rect, item.suggested_price_minor);
                } catch {
                  setAnalysisError(
                    "The adjusted recommendation is invalid or overlaps an existing region.",
                  );
                }
              }}
            />
          </div>
        ) : (
          <div className="image-upload-wrap" role="status">
            {error ? "Image unavailable." : "Loading canonical image..."}
          </div>
        )}
        {sidebar && source && !preview && (
          <RegionSidebar
            regions={regions}
            selected={selected}
            setSelected={selectRegion}
            remove={(id) => {
              if (
                !snapshot.current ||
                !editorCapabilities({
                  status: snapshot.current.status,
                  firstPublishedAt: snapshot.current.first_published_at,
                }).deleteRegion ||
                status !== "Saved"
              )
                return;
              if (pendingRegionInput) {
                setError(
                  "Apply the current region changes before deleting a region.",
                );
                return;
              }
              if (window.confirm("Delete this region?"))
                persist(
                  (options) => deleteSection(contentId, id, options),
                  null,
                  null,
                  { kind: "delete", id },
                );
            }}
            size={source}
            update={update}
            ai={ai}
            aiContent={
              <AIRecommendationsPanel
                available={aiReady}
                canAnalyze={canAnalyze && !analysisRateLimited}
                loading={analysisLoading}
                analysis={currentAnalysis}
                reviewSession={reviewSession}
                stale={!!analysis && !currentAnalysis}
                selected={selectedAI}
                onSelect={(id, adjusting) => {
                  if (adjusting)
                    adjustmentOriginal.current =
                      currentAnalysis?.recommendations.find(
                        (item) => item.id === id,
                      );
                  setSelectedAI(id);
                  setAdjustingAI(adjusting ? id : null);
                  setTool("select");
                }}
                onAnalyze={() => setAiConfirmation(true)}
                onCancel={() => {
                  analysisController.current?.abort();
                  setAnalysisLoading(false);
                }}
                onCancelAdjust={() => {
                  const original = adjustmentOriginal.current;
                  if (original)
                    setAnalysis(
                      (current) =>
                        current && {
                          ...current,
                          recommendations: current.recommendations.map(
                            (item) =>
                              item.id === original.id ? original : item,
                          ),
                        },
                    );
                  adjustmentOriginal.current = null;
                  setAdjustingAI(null);
                }}
                onDismiss={(id) => {
                  setReviewSession((current) => dismissReviewItem(current, id));
                  setAnalysis(
                    (current) =>
                      current && {
                        ...current,
                        recommendations: current.recommendations.filter(
                          (item) => item.id !== id,
                        ),
                      },
                  );
                  if (selectedAI === id) setSelectedAI(null);
                  if (adjustingAI === id) setAdjustingAI(null);
                }}
                onAdjust={(id, rect, price) => {
                  updateRecommendation(id, rect, price);
                  adjustmentOriginal.current = null;
                  setAdjustingAI(null);
                }}
                onAccept={acceptRecommendation}
                regions={regions}
                dimensions={source}
                error={analysisError}
                onManual={() => {
                  setAi(false);
                  setTool("lock");
                }}
              />
            }
            metadata={metadata}
            setMetadata={(next) => {
              setMetadata(next);
              if (status === "Saved") setStatus("Unsaved changes");
            }}
            serverMode
            geometryEditable={geometryEditable}
            busy={busy || status === "Synchronization required"}
            onPendingChange={setPendingRegionInput}
            regionDisabled={status !== "Saved" || busy}
            saveMetadata={() => {
              if (
                !snapshot.current ||
                !editorCapabilities({
                  status: snapshot.current.status,
                  firstPublishedAt: snapshot.current.first_published_at,
                }).metadata
              )
                return;
              const title = metadata.title.trim();
              const description = metadata.description.trim();
              const category = metadata.category.trim();
              if (
                !title ||
                title.length > 160 ||
                description.length > 1000 ||
                (category &&
                  (category.length > 48 ||
                    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category)))
              ) {
                setError("Enter valid metadata before saving.");
                return;
              }
              const values = { title, description, category: category || null };
              const body = Object.fromEntries(
                Object.entries(values).filter(
                  ([key, value]) => value !== snapshot.current[key],
                ),
              );
              if (!Object.keys(body).length) {
                setStatus("Saved");
                return;
              }
              persist(
                (options) => updateMetadata(contentId, body, options),
                null,
                null,
                { kind: "metadata", body },
              );
            }}
          />
        )}
      </main>
      {aiConfirmation && <AIConfirmation key={`${content?.id}:${content?.revision}:${user.id}`} canGenerate={aiReady && canAnalyze && !analysisLoading} onClose={() => setAiConfirmation(false)} onConfirm={() => { setAiConfirmation(false); startAnalysis(); }} />}
      {lifecycleAction && content && (
        <LifecycleDialog
          action={lifecycleAction}
          content={content}
          issues={issues}
          busy={busy}
          onClose={() => setLifecycleAction(null)}
          onConfirm={() => {
            if (
              lifecycleAction === "publish" &&
              publicationIssues(snapshot.current, {
                userId: user.id,
                status,
                busy: active.current,
                pendingInput: pendingRegionInput || !!conflict,
                previewRevision,
              }).length
            )
              return;
            if (
              lifecycleAction === "unpublish" &&
              snapshot.current?.status !== "published"
            )
              return;
            const action = lifecycleAction;
            persist(
              (options) =>
                action === "publish"
                  ? publishImage(contentId, options)
                  : unpublishImage(contentId, options),
              action === "publish" ? "published" : "unpublished",
            );
          }}
        />
      )}
      {error && (
        <FloatingNotice onDismiss={() => setError("")}>
          {error}{" "}
          <button
            type="button"
            onClick={() => {
              if (
                !window.confirm(
                  "Reload the server draft and discard any unconfirmed local input?",
                )
              )
                return;
              setContent(null);
              setSource(null);
              setStatus("Loading...");
              setRetry((value) => value + 1);
            }}
          >
            Reload server draft
          </button>
        </FloatingNotice>
      )}
      {notice && (
        <DismissibleNotice key={notice} onDismiss={() => setNotice("")}>
          {notice}
        </DismissibleNotice>
      )}
      <footer className="image-status">
        <span>
          {source
            ? `${source.width} × ${source.height} px · PNG`
            : "No image loaded"}{" "}
          · {Math.round(zoom * 100)}%
        </span>
        <span>
          {regions.length} monetized regions · {status}
        </span>
      </footer>
    </div>
  );
}
