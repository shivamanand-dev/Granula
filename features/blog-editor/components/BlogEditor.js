"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import {
  $getRoot,
  $nodesOfType,
  COMMAND_PRIORITY_CRITICAL,
  FORMAT_TEXT_COMMAND,
  HISTORIC_TAG,
  REDO_COMMAND,
  UNDO_COMMAND,
} from "lexical";
import { MarkNode } from "@lexical/mark";
import {
  Sparkles,
  ArrowLeft,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  LockKeyhole,
  Undo2,
  Redo2,
  PanelRightClose,
  PanelRightOpen,
  Trash2,
  Eye,
  Save,
  ArrowUpRight,
} from "lucide-react";
import { createDocumentHistory } from "../utils/history";
import { formatPricePaise, parsePricePaise } from "../utils/price";
import { registerBlogSelectionListener } from "../utils/editorSelection";
import { $selectTextRange, $captureSelectionIntent } from "../utils/selectionRange";
import { recommendationDomRange } from "../utils/recommendationHighlight";
import { registerPremiumBoundaryInsertion } from "../utils/premiumBoundary";
import { applyConfirmedSectionHighlight } from "../utils/confirmedSection";
import {
  persistSectionChange,
  sectionChange,
  reconcileSectionHighlights,
} from "../utils/manageSection";
import { $inlineSectionRanges } from "../utils/inlineRanges";
import { confirmBlogSave } from "../utils/saveConfirmation";
import {
  validateSectionRanges,
  validateTextRange,
  rangesOverlap,
  sameTextSelection,
  sameBlogContent,
} from "../utils/blogDocument";
import { $serializeBlogDocument } from "../utils/lexicalDocument";
import {
  createBlogEditorConfig,
  $initializeOwnerBlog,
} from "../utils/blogEditorConfig";
import {
  createBlog,
  updateBlog,
  getBlogPreview,
  publishBlog,
  unpublishBlog,
  createTextSection,
  getOwnedBlog,
  getBlogPriceLimits,
} from "../services/blog.service";
import { getCurrentUser } from "@/lib/api/auth";
import { useAuth } from "@/hooks/useAuth";
import BlogPreview from "./BlogPreview";
import AIConfirmation from "@/features/wallet/AIConfirmation";
import useAiReadiness from "@/features/wallet/useAiReadiness";
import { createAnalysisIntent, analyzeContent, retireSettledAnalysis, markAnalysisResponseHandled, analysisErrorMessage } from "@/features/wallet/ai.service";
import { aiAvailable } from "@/features/image/services/aiAnalysis.service";
import BlogLifecycleDialog from "./BlogLifecycleDialog";
import { blogPublicationChecklist } from "../utils/publicationChecklist";
import FloatingNotice from "@/components/ui/FloatingNotice";
import Tooltip from "@/components/ui/Tooltip";
import {
  fingerprintBlog,
  readBlogRecovery,
  saveBlogRecovery,
  clearBlogRecovery,
} from "../services/blogRecovery";

function EditorControls({ owner, blockIds, returnTo }) {
  const [editor] = useLexicalComposerContext();
  const router = useRouter();
  const aiReadiness = useAiReadiness();
  const { status: authStatus, user, authContext } = useAuth();
  const [title, setTitle] = useState(owner?.title || "");
  const [description, setDescription] = useState(owner?.description || "");
  const [category, setCategory] = useState(owner?.category || "");
  const [serverState, setServerState] = useState(owner ? "Saved" : "Not saved");
  const [busy, setBusy] = useState(false);
  const [changeVersion, setChangeVersion] = useState(0);
  const [preview, setPreview] = useState(null);
  const [aiConfirmation, setAiConfirmation] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [activeAiSuggestion, setActiveAiSuggestion] = useState(null);
  const [aiHighlightSupported, setAiHighlightSupported] = useState(null);
  const aiRanges = useRef(new Map());
  const [lifecycleDialog, setLifecycleDialog] = useState(null);
  const [previewRevision, setPreviewRevision] = useState(null);
  const serverRevision = useRef(owner?.revision || null);
  const creationIntent = useRef(null);
  const [recovery, setRecovery] = useState(null);
  const [recoveryLoaded, setRecoveryLoaded] = useState(!!owner);
  const [recoveryError, setRecoveryError] = useState("");
  const canWrite = !!owner || (!!recovery && !recovery.contentId);
  const pendingMutation = useRef(false);
  const activeSave = useRef(null);
  const submittingSection = useRef(false);
  const syncBlocked = useRef(false);
  const mutationAbort = useRef(null);
  const [lifecycle, setLifecycle] = useState(owner?.status);
  const ownerFrozen =
    !!owner && (lifecycle !== "draft" || !!owner.first_published_at);
  const [sections, setSections] = useState(() => owner?.sections || []);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [dialog, setDialog] = useState(null);
  const [activeSection, setActiveSection] = useState(null);
  const [adjusting, setAdjusting] = useState(null);
  const adjustmentRef = useRef(null);
  const [limits, setLimits] = useState(null);
  const [error, setError] = useState("");
  const [showPublicNotice, setShowPublicNotice] = useState(true);
  const [publicationSuccess, setPublicationSuccess] = useState("");
  const [showRecoveryNotice, setShowRecoveryNotice] = useState(true);
  const [showRecoveryError, setShowRecoveryError] = useState(true);
  const [stats, setStats] = useState({ words: 0, characters: 0 });
  const sectionsRef = useRef(owner?.sections || []);
  const confirmedDocument = useRef(owner?.document || null);
  const [savedDocument, setSavedDocument] = useState(owner?.document || null);
  const selectionIntent = useRef(null);
  const [selectionReady, setSelectionReady] = useState(false);
  const [selectionStatus, setSelectionStatus] = useState(
    "Select at least three words to prepare a premium section.",
  );
  const revisionRef = useRef(0);
  const restoringRef = useRef(false);
  const historyRef = useRef(null);
  const [historyAvailability, setHistoryAvailability] = useState({ canUndo: false, canRedo: false });
  const dialogRef = useRef(null);
  const hasUnsavedChanges = useRef(false);

  useEffect(() => {
    if (!owner || !["published", "unpublished"].includes(owner.status)) return;
    try {
      const key = `blog-${owner.status}:${owner.id}`;
      if (sessionStorage.getItem(key) !== String(owner.revision)) return;
      sessionStorage.removeItem(key);
      queueMicrotask(() => setPublicationSuccess(owner.status));
    } catch { /* Storage may be unavailable. */ }
  }, [owner]);

  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    getBlogPriceLimits(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setLimits(value);
      })
      .catch(() => {
        /* The server enforces limits when config is unavailable. */
      });
    return () => controller.abort();
  }, [owner]);

  useEffect(() => {
    const paint = (state) =>
      state.read(() => {
        for (const mark of $nodesOfType(MarkNode)) {
          const element = editor.getElementByKey(mark.getKey());
          if (!element) continue;
          const id = mark.getIDs()[0];
          element.dataset.blogSection = id;
          element.classList.toggle("blog-mark-active", id === activeSection);
        }
      });
    paint(editor.getEditorState());
    return editor.registerUpdateListener(({ editorState }) =>
      paint(editorState),
    );
  }, [editor, activeSection]);

  useEffect(() => {
    if (!pendingMutation.current) editor.setEditable(canWrite && !ownerFrozen);
  }, [editor, canWrite, ownerFrozen]);

  useEffect(() => {
    return () => {
      mutationAbort.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (owner || !user?.id) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        setRecovery(readBlogRecovery(window.localStorage, user.id));
      } catch (problem) {
        setRecoveryError(
          problem.message || "Draft recovery storage is unavailable.",
        );
      } finally {
        setRecoveryLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, [owner, user?.id]);

  function markDirty() {
    setAiAnalysis(null);
    hasUnsavedChanges.current = true;
    setPreviewRevision(null);
    revisionRef.current += 1;
    setChangeVersion((value) => value + 1);
    if (owner && !syncBlocked.current) setServerState("Unsaved changes");
  }

  const performSave = useCallback(async () => {
    if (
      !owner ||
      ownerFrozen ||
      syncBlocked.current ||
      pendingMutation.current ||
      !hasUnsavedChanges.current ||
      authStatus !== "authenticated" ||
      !user?.id ||
      !recoveryLoaded ||
      recoveryError
    )
      return (
        !hasUnsavedChanges.current &&
        !pendingMutation.current &&
        !syncBlocked.current
      );
    let body;
    try {
      if (!title.trim() || title.trim().length > 160)
        throw new Error("Add a title of up to 160 characters.");
      if (
        description.length > 1000 ||
        (category && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category))
      )
        throw new Error("Check the description and category slug.");
      const snapshot = editor.getEditorState().read(() => {
        const current = $serializeBlogDocument(
          blockIds.current,
          undefined,
          new Set(sectionsRef.current.map((section) => section.id)),
        );
        return {
          document: current,
          sections: $inlineSectionRanges(
            confirmedDocument.current,
            current,
            sectionsRef.current,
            blockIds.current,
          ),
        };
      });
      const { document, sections: remapped } = snapshot;
      body = {
        title: title.trim(),
        description,
        category: category || null,
        document,
        text_section_ranges: remapped.map((section) => ({
          section_id: section.id,
          range: section.selection.range,
        })),
      };
    } catch (problem) {
      setError(problem.message);
      setServerState("Unsaved changes");
      return false;
    }
    const version = revisionRef.current;
    const controller = new AbortController();
    mutationAbort.current = controller;
    pendingMutation.current = true;
    setBusy(true);
    setServerState("Saving");
    setError("");
    try {
      const session = await getCurrentUser({ signal: controller.signal });
      if (session.user.id !== user.id) throw new Error("Your session changed.");
      const result = await updateBlog(owner.id, body, {
        context: session.context,
        expectedRevision: serverRevision.current,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      confirmBlogSave(result, body, sectionsRef.current, serverRevision.current);
      serverRevision.current = result.revision;
      confirmedDocument.current = result.document;
      sectionsRef.current = result.sections;
      setSections(result.sections);
      setSavedDocument(result.document);
      if (revisionRef.current === version) {
        hasUnsavedChanges.current = false;
        setServerState("Saved");
      } else {
        setServerState("Unsaved changes");
        setChangeVersion((value) => value + 1);
      }
      return revisionRef.current === version;
    } catch (problem) {
      if (!controller.signal.aborted) {
        syncBlocked.current = true;
        setServerState(
          problem.status === 412 ? "Conflict detected" : "Save failed",
        );
        setError(
          problem.status === 412
            ? "This draft changed elsewhere. Copy your unsaved text before reopening the latest version."
            : problem.status === 400
              ? "The server rejected this draft. Your edits remain here; copy them before reopening the draft to review its premium passages."
              : problem.status === 401 || problem.status === 403
                ? "Your session cannot save this draft. Copy your unsaved text and sign in again."
                : "Save could not be confirmed. Copy your unsaved text and reopen the draft before trying again.",
        );
      }
      return false;
    } finally {
      pendingMutation.current = false;
      if (!controller.signal.aborted) setBusy(false);
    }
  }, [
    owner,
    ownerFrozen,
    authStatus,
    user,
    title,
    description,
    category,
    editor,
    blockIds,
    recoveryLoaded,
    recoveryError,
  ]);

  const saveServerDraft = useCallback(() => {
    if (activeSave.current) return activeSave.current;
    const promise = performSave();
    activeSave.current = promise;
    promise.finally(() => {
      if (activeSave.current === promise) activeSave.current = null;
    });
    return promise;
  }, [performSave]);

  useEffect(() => {
    if (
      !owner ||
      !changeVersion ||
      serverState === "Conflict detected" ||
      serverState === "Save failed"
    )
      return;
    const timer = setTimeout(() => {
      saveServerDraft();
    }, 1200);
    return () => clearTimeout(timer);
  }, [owner, changeVersion, saveServerDraft, serverState]);

  async function createServerDraft() {
    if (
      pendingMutation.current ||
      authStatus !== "authenticated" ||
      !user?.id
    ) {
      setError("Sign in before creating a server draft.");
      return;
    }
    let body;
    try {
      if (!title.trim() || title.trim().length > 160)
        throw new Error("Add a title of up to 160 characters.");
      if (!description.trim())
        throw new Error("Add a description before creating your draft.");
      if (
        description.length > 1000 ||
        (category && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category))
      )
        throw new Error("Check the description and category slug.");
      body = {
        title: title.trim(),
        description,
        category: category || null,
        document: editor
          .getEditorState()
          .read(() => $serializeBlogDocument(blockIds.current)),
      };
    } catch (problem) {
      setError(problem.message);
      return;
    }
    const controller = new AbortController();
    mutationAbort.current = controller;
    pendingMutation.current = true;
    setBusy(true);
    setError("");
    editor.setEditable(false);
    setServerState("Creating draft");
    try {
      const session = await getCurrentUser({ signal: controller.signal });
      if (session.user.id !== user.id) throw new Error("Your session changed.");
      let record = readBlogRecovery(window.localStorage, user.id);
      if (record?.contentId) {
        router.replace(`/studio/blog/${record.contentId}?from=${returnTo === "/library" ? "library" : "studio"}`);
        return;
      }
      if (record) {
        if (Date.now() - record.createdAt >= 24 * 60 * 60 * 1000)
          throw new Error(
            "The safe retry window has expired. Check Studio before discarding the recovery record.",
          );
        if (record.blockIds.length !== body.document.blocks.length)
          throw new Error(
            "The earlier draft may have been created. Restore the exact original content to retry, or check Studio.",
          );
        editor.getEditorState().read(() =>
          $getRoot()
            .getChildren()
            .forEach((block, index) =>
              blockIds.current.set(block.getKey(), record.blockIds[index]),
            ),
        );
        body.document = editor
          .getEditorState()
          .read(() => $serializeBlogDocument(blockIds.current));
        if ((await fingerprintBlog(body)) !== record.payloadHash)
          throw new Error(
            "The earlier draft may have been created. Restore the exact original content to retry, or check Studio.",
          );
      } else {
        record = {
          key: crypto.randomUUID(),
          payloadHash: await fingerprintBlog(body),
          createdAt: Date.now(),
          blockIds: body.document.blocks.map((block) => block.id),
          contentId: null,
        };
        saveBlogRecovery(window.localStorage, user.id, record);
      }
      creationIntent.current = { body, key: record.key };
      if (controller.signal.aborted) return;
      setRecovery(record);
      const result = await createBlog(creationIntent.current.body, {
        context: session.context,
        key: creationIntent.current.key,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      saveBlogRecovery(window.localStorage, user.id, {
        ...record,
        contentId: result.id,
      });
      if (
        result.title !== body.title ||
        result.description !== body.description ||
        (result.category || null) !== body.category ||
        JSON.stringify(result.document) !== JSON.stringify(body.document)
      ) {
        setRecovery({ ...record, contentId: result.id });
        throw new Error(
          "The server draft differs from your text. Copy your work before opening the confirmed draft.",
        );
      }
      hasUnsavedChanges.current = false;
      router.replace(`/studio/blog/${result.id}?from=${returnTo === "/library" ? "library" : "studio"}`);
    } catch (problem) {
      if (!controller.signal.aborted) {
        setServerState("Creation unconfirmed");
        setError(
          problem.code === "NETWORK_ERROR" ||
            problem.status ||
            problem.code === "INVALID_RESPONSE"
            ? "Draft creation could not be confirmed. Retry the same unchanged draft or check Studio before creating another."
            : problem.message || "Draft creation could not be confirmed.",
        );
        try {
          const pending = readBlogRecovery(window.localStorage, user.id);
          editor.setEditable(!!pending && !pending.contentId);
        } catch {
          editor.setEditable(false);
        }
      }
    } finally {
      pendingMutation.current = false;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function openServerPreview() {
    if (!owner || busy || serverState !== "Saved" || syncBlocked.current)
      return;
    const version = revisionRef.current;
    const controller = new AbortController();
    mutationAbort.current = controller;
    pendingMutation.current = true;
    setBusy(true);
    setError("");
    try {
      const session = await getCurrentUser({ signal: controller.signal });
      if (session.user.id !== user.id) throw new Error();
      const result = await getBlogPreview(owner.id, {
        context: session.context,
        expectedRevision: serverRevision.current,
        signal: controller.signal,
      });
      if (result.sections.length !== sectionsRef.current.length ||
          result.sections.some((section) => !sectionsRef.current.some((saved) => saved.id === section.id && saved.price_minor === section.price_minor)))
        throw new Error("The preview does not match the saved sections.");
      if (revisionRef.current !== version)
        throw new Error("Draft changed while loading preview.");
      if (!controller.signal.aborted) {
        setPreview(result);
        setPreviewRevision(result.revision);
      }
    } catch {
      if (!controller.signal.aborted)
        setError(
          "The current safe preview could not be loaded. Save or reopen the draft and try again.",
        );
    } finally {
      pendingMutation.current = false;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function changePublication() {
    if (!owner || busy || pendingMutation.current || activeSave.current || hasUnsavedChanges.current || serverState !== "Saved" || syncBlocked.current)
      return;
    const unpublish = lifecycle === "published";
    if (!unpublish && blogPublicationChecklist({ title, document: confirmedDocument.current, sections: sectionsRef.current, revision: serverRevision.current, previewRevision, saved: serverState === "Saved" && !hasUnsavedChanges.current, pending: pendingMutation.current || !!activeSave.current || submittingSection.current, blocked: syncBlocked.current, limits }).some((item) => !item.ok)) return;
    if (!unpublish && sectionsRef.current.some((section) => !Number.isSafeInteger(section.price_minor) || section.price_minor <= 0 || (limits && (section.price_minor < limits.min || section.price_minor > limits.max)))) {
      setError("Set a valid price for every premium section before publishing.");
      return;
    }
    if (!unpublish && previewRevision !== serverRevision.current) {
      setError("Open the current safe preview before publishing.");
      return;
    }
    if (
      !unpublish &&
      !editor.getEditorState().read(() => $getRoot().getTextContent().trim())
    ) {
      setError("Add some text before publishing.");
      return;
    }
    const controller = new AbortController();
    mutationAbort.current = controller;
    pendingMutation.current = true;
    setBusy(true);
    setError("");
    editor.setEditable(false);
    let completed = false;
    try {
      const session = await getCurrentUser({ signal: controller.signal });
      if (session.user.id !== user.id) throw new Error();
      const mutate = unpublish ? unpublishBlog : publishBlog;
      const confirmed = await mutate(owner.id, {
        context: session.context,
        expectedRevision: serverRevision.current,
        signal: controller.signal,
      });
      if (confirmed.status !== (unpublish ? "unpublished" : "published")) throw new Error("Unexpected lifecycle state.");
      if (!controller.signal.aborted) {
        completed = true;
        hasUnsavedChanges.current = false;
        try { sessionStorage.setItem(`blog-${confirmed.status}:${owner.id}`, String(confirmed.revision)); } catch { /* Reload still reconciles the confirmed state. */ }
        window.location.reload();
      }
    } catch {
      if (!controller.signal.aborted) {
        syncBlocked.current = true;
        setLifecycleDialog(null);
        setServerState("Sync required");
        try {
          const session = await getCurrentUser({ signal: controller.signal });
          if (session.user.id !== user.id) throw new Error("Session changed.");
          const latest = await getOwnedBlog(owner.id, { context: session.context, signal: controller.signal });
          if (controller.signal.aborted) return;
          setError(latest.status === (unpublish ? "unpublished" : "published")
            ? "The server confirms the requested publication state. Reopen the blog to continue."
            : "The server reports a different publication state. Reopen the blog to review the latest revision before retrying.");
        } catch {
          if (!controller.signal.aborted) setError("The publication result could not be confirmed. Reopen this blog to check its status.");
        }
      }
    } finally {
      pendingMutation.current = false;
      if (!controller.signal.aborted) {
        if (!completed) editor.setEditable(!ownerFrozen && !syncBlocked.current);
        setBusy(false);
      }
    }
  }

  useEffect(() => {
    function warnBeforeLeaving(event) {
      if (!hasUnsavedChanges.current) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, []);

  const restoreHistory = useCallback(
    (direction) => {
      if (ownerFrozen || pendingMutation.current) return;
      if (!historyRef.current) return;
      restoringRef.current = true;
      const restored = historyRef.current[direction]();
      if (restored) {
        setAiAnalysis(null);
        if (!owner) {
          sectionsRef.current = restored;
          setSections(restored);
        }
        revisionRef.current += 1;
        hasUnsavedChanges.current = true;
        setPreviewRevision(null);
        if (owner && !syncBlocked.current) {
          setServerState("Unsaved changes");
          setChangeVersion((value) => value + 1);
        }
      }
      queueMicrotask(() => {
        restoringRef.current = false;
      });
    },
    [owner, ownerFrozen],
  );

  useEffect(() => {
    historyRef.current = createDocumentHistory(editor, sectionsRef.current, setHistoryAvailability);
    const boundaryInsertion = registerPremiumBoundaryInsertion(editor);
    const unregister = editor.registerUpdateListener(
      ({ editorState, dirtyElements, dirtyLeaves, tags }) => {
        editorState.read(() => {
          const text = $getRoot().getTextContent();
          setStats({
            words: text.trim() ? text.trim().split(/\s+/u).length : 0,
            characters: Array.from(text).length,
          });
        });
        if (restoringRef.current || tags.has(HISTORIC_TAG) || (!dirtyElements.size && !dirtyLeaves.size))
          return;
        selectionIntent.current = null;
        setSelectionReady(false);
        setAiAnalysis(null);
        hasUnsavedChanges.current = true;
        setPreviewRevision(null);
        revisionRef.current += 1;
        if (owner && !syncBlocked.current) {
          setServerState("Unsaved changes");
          setChangeVersion((value) => value + 1);
        }
        historyRef.current?.record(sectionsRef.current);
      },
    );
    const undo = editor.registerCommand(
      UNDO_COMMAND,
      () => {
        restoreHistory("undo");
        return true;
      },
      COMMAND_PRIORITY_CRITICAL,
    );
    const redo = editor.registerCommand(
      REDO_COMMAND,
      () => {
        restoreHistory("redo");
        return true;
      },
      COMMAND_PRIORITY_CRITICAL,
    );
    const selectionChange = registerBlogSelectionListener(editor, {
      blockIds: () => blockIds.current,
      getSections: () => sectionsRef.current,
      getRevision: () => revisionRef.current,
      getAdjustmentId: () => adjustmentRef.current,
      unavailableReason: () =>
        ownerFrozen
          ? "Premium selections are locked after publication."
          : !owner || authStatus !== "authenticated"
            ? "Save a draft and sign in to prepare a premium selection."
            : "",
      onIntent: (intent) => {
        selectionIntent.current = intent;
        setSelectionReady(!!intent);
      },
      onStatus: setSelectionStatus,
    });
    return () => {
      unregister();
      undo();
      redo();
      selectionChange();
      boundaryInsertion();
    };
  }, [editor, restoreHistory, owner, ownerFrozen, authStatus, blockIds]);

  useEffect(() => {
    if (dialog && dialogRef.current && !dialogRef.current.open)
      dialogRef.current.showModal();
  }, [dialog]);

  function openSelection() {
    setError("");
    const intent = selectionIntent.current;
    if (!intent || intent.revision !== revisionRef.current) {
      setError("Select text to monetize.");
      return;
    }
    editor.getEditorState().read(() => {
      const selection = intent.selection;
      setDialog({
        mode: adjusting ? "adjust" : "create",
        sectionId: adjusting,
        selection: selection.clone(),
        range: intent.range,
        revision: intent.revision,
        text: intent.text,
        price: "",
        label: "",
        teaser: "",
      });
    });
  }

  async function generateBlogRecommendations() {
    if (!owner || ownerFrozen || busy || pendingMutation.current || activeSave.current || hasUnsavedChanges.current || syncBlocked.current || serverState !== "Saved" || !aiAvailable(aiReadiness) || !authContext || !user?.id) return;
    const version = revisionRef.current;
    const revision = serverRevision.current;
    const account = user.id;
    const content = { ...owner, revision, document: confirmedDocument.current, sections: sectionsRef.current };
    const intent = createAnalysisIntent({ contentId: owner.id, revision, userId: account, context: authContext });
    setBusy(true); setError(""); setAiConfirmation(false);
    try {
      const result = await analyzeContent({ intent, content, limits: aiReadiness.limits, consent: true });
      if (revisionRef.current !== version || serverRevision.current !== revision || hasUnsavedChanges.current) throw new Error("The article changed. Recommendations cannot be applied.");
      setAiAnalysis(result);
      if (result.outcome !== "insufficient_source") {
        try {
          const withLock = navigator.locks?.request ? (name, action) => navigator.locks.request(name, { mode: "exclusive" }, action) : undefined;
          await markAnalysisResponseHandled({ storage: localStorage, intent, withLock, verifySession: getCurrentUser });
          await retireSettledAnalysis({ storage: localStorage, userId: account, context: authContext, expectedIntent: intent, responseHandled: true, verifySession: getCurrentUser, withLock });
        }
        catch { setError("Recommendations were received, but billing is not yet confirmed. Review wallet usage."); }
      }
    } catch (problem) { setError(analysisErrorMessage(problem)); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    const ranges = aiRanges.current;
    const registry = globalThis.CSS?.highlights;
    const HighlightClass = globalThis.Highlight;
    let live = true;
    queueMicrotask(() => { if (live) setAiHighlightSupported(!!registry && typeof HighlightClass === "function"); });
    if (!registry || typeof HighlightClass !== "function") return () => { live = false; };
    const normal = new HighlightClass();
    const active = new HighlightClass();
    active.priority = 1;
    const paint = () => {
      normal.clear(); active.clear(); ranges.clear();
      if (!aiAnalysis || !savedDocument) return;
      for (const item of aiAnalysis.recommendations) {
        try {
          const range = recommendationDomRange(editor, blockIds.current, savedDocument, item.selection.range);
          ranges.set(item.id, range);
          (item.id === activeAiSuggestion ? active : normal).add(range);
        } catch { /* Stale or invalid suggestions are never painted. */ }
      }
    };
    registry.set("blog-ai-suggestions", normal);
    registry.set("blog-ai-active", active);
    paint();
    const unsubscribe = editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => {
      if (dirtyElements.size || dirtyLeaves.size) { normal.clear(); active.clear(); ranges.clear(); }
      else paint();
    });
    return () => {
      live = false; unsubscribe(); ranges.clear();
      if (registry.get("blog-ai-suggestions") === normal) registry.delete("blog-ai-suggestions");
      if (registry.get("blog-ai-active") === active) registry.delete("blog-ai-active");
    };
  }, [editor, blockIds, savedDocument, aiAnalysis, activeAiSuggestion]);

  function activateAiSuggestion(id) {
    setActiveAiSuggestion(id);
    const range = aiRanges.current.get(id);
    const element = range?.startContainer.parentElement;
    element?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  }

  function reviewAiRecommendation(item, useCurrentSelection = false) {
    if (!owner || ownerFrozen || busy || serverState !== "Saved" || syncBlocked.current || hasUnsavedChanges.current || !aiAnalysis || aiAnalysis.revision !== serverRevision.current) { setError("Save and reopen a current recommendation before continuing."); return; }
    try {
      let selected;
      editor.update(() => {
        const current = $serializeBlogDocument(blockIds.current, undefined, new Set(sectionsRef.current.map((section) => section.id)));
        if (!sameBlogContent(current, confirmedDocument.current)) throw new Error("The article changed. Save it before reviewing suggestions.");
        const selection = useCurrentSelection ? selectionIntent.current?.selection : $selectTextRange(current, item.selection.range, blockIds.current, sectionsRef.current);
        selected = $captureSelectionIntent(selection, current, blockIds.current, sectionsRef.current, revisionRef.current);
      }, { discrete: true });
      if (!selected) throw new Error("Select a passage before reviewing it.");
      if (useCurrentSelection) setAiAnalysis((current) => current && ({ ...current, recommendations: current.recommendations.map((entry) => entry.id === item.id ? { ...entry, selection: { kind: "text", range: selected.range } } : entry) }));
      setActiveAiSuggestion(item.id);
      setDialog({ ...selected, mode: "create", aiId: item.id, aiRevision: aiAnalysis.revision, price: (item.suggested_price_minor / 100).toFixed(2), label: item.description.slice(0, 100).trim() });
      setError("");
    } catch (problem) { setError(problem.message || "The suggested passage is unavailable."); }
  }

  async function createConfirmedSelection(event) {
    event.preventDefault();
    if (
      submittingSection.current ||
      !owner ||
      ownerFrozen ||
      authStatus !== "authenticated" ||
      syncBlocked.current
    )
      return;
    submittingSection.current = true;
    const intent = dialog;
    let controller;
    let requestStarted = false;
    let expectedRevision;
    let payload;
    try {
      if (intent.aiId && (!aiAnalysis || intent.aiRevision !== serverRevision.current || aiAnalysis.revision !== serverRevision.current)) throw new Error("This suggestion is no longer current.");
      const sectionName = intent.aiId ? intent.label.trim() : "";
      if (intent.aiId && (!sectionName || sectionName.length > 100 || /[\x00-\x1f\x7f]/.test(sectionName))) throw new Error("Enter a valid section name of up to 100 characters.");
      const pricePaise = intent.price.trim()
        ? parsePricePaise(intent.price)
        : null;
      if (intent.revision !== revisionRef.current)
        throw new Error("The selection has changed. Select the text again.");
      if (hasUnsavedChanges.current || activeSave.current) {
        if (!(await saveServerDraft())) return;
      }
      if (intent.revision !== revisionRef.current || hasUnsavedChanges.current)
        throw new Error(
          "The article changed while saving. Select the passage again.",
        );
      if (
        validateTextRange(confirmedDocument.current, intent.range, {
          minimumWords: 3,
        }).text !== intent.text
      )
        throw new Error("The saved passage changed. Select it again.");
      if (
        sectionsRef.current.some((section) =>
          rangesOverlap(
            confirmedDocument.current,
            section.selection.range,
            intent.range,
          ),
        )
      )
        throw new Error("This selection overlaps an existing premium section.");
      controller = new AbortController();
      mutationAbort.current = controller;
      pendingMutation.current = true;
      setBusy(true);
      setError("");
      editor.setEditable(false);
      const session = await getCurrentUser({ signal: controller.signal });
      if (
        session.user.id !== user.id ||
        !authContext ||
        session.context !== authContext
      )
        throw new Error("Your session changed. Sign in again.");
      expectedRevision = serverRevision.current;
      payload = {
        selection: { kind: "text", range: intent.range },
        price_minor: pricePaise,
        ...(sectionName ? { name: sectionName } : {}),
      };
      requestStarted = true;
      const result = await createTextSection(owner.id, payload, {
        context: session.context,
        expectedRevision,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      applyConfirmedSection(result.section, result.revision, intent);
    } catch (problem) {
      if (requestStarted && intent?.aiId) setAiAnalysis(null);
      if (controller?.signal.aborted) return;
      if (
        requestStarted &&
        !(
          problem.status >= 400 &&
          problem.status < 500 &&
          problem.status !== 409 &&
          problem.status !== 412 &&
          problem.status !== 429
        )
      ) {
        try {
          const session = await getCurrentUser({ signal: controller.signal });
          if (
            session.user.id !== user.id ||
            !authContext ||
            session.context !== authContext
          )
            throw new Error("Session changed.");
          const latest = await getOwnedBlog(owner.id, {
            context: session.context,
            signal: controller.signal,
          });
          validateSectionRanges(latest.document, latest.sections);
          const existing = sectionsRef.current;
          const sameExisting = existing.every((item) =>
            latest.sections.some(
              (remote) =>
                remote.id === item.id &&
                sameTextSelection(remote.selection, item.selection) &&
                remote.price_minor === item.price_minor,
            ),
          );
          const added = latest.sections.filter(
            (item) => !existing.some((old) => old.id === item.id),
          );
          const sameDocument =
            JSON.stringify(latest.document) ===
            JSON.stringify(confirmedDocument.current);
          const sameMetadata =
            latest.title === title.trim() &&
            latest.description === description &&
            (latest.category || null) === (category || null);
          if (
            latest.status === "draft" &&
            sameExisting &&
            sameDocument &&
            sameMetadata &&
            added.length === 1 &&
            added[0].content_id === owner.id &&
            sameTextSelection(added[0].selection, payload.selection) &&
            added[0].price_minor === payload.price_minor &&
            (payload.name === undefined || added[0].name === payload.name) &&
            added[0].currency === "INR" &&
            latest.revision > expectedRevision
          ) {
            applyConfirmedSection(added[0], latest.revision, intent);
          } else if (
            latest.status === "draft" &&
            sameExisting &&
            sameDocument &&
            sameMetadata &&
            !added.length &&
            latest.revision === expectedRevision
          ) {
            syncBlocked.current = true;
            setServerState("Sync required");
            setError(
              "The section result is still uncertain. Reopen the draft and check the saved sections before trying again.",
            );
          } else {
            throw new Error(
              "The draft changed while the request was in progress.",
            );
          }
        } catch {
          syncBlocked.current = true;
          setServerState("Sync required");
          setError(
            "The section result could not be safely reconciled. Reopen the draft to review the latest saved version.",
          );
        }
      } else {
        setError(
          problem.message || "The section could not be created. Try again.",
        );
      }
    } finally {
      submittingSection.current = false;
      if (controller && !controller.signal.aborted) {
        pendingMutation.current = false;
        editor.setEditable(!ownerFrozen && !syncBlocked.current);
        setBusy(false);
      }
    }
  }

  function applyConfirmedSection(section, revision, intent) {
    restoringRef.current = true;
    try {
      const next = applyConfirmedSectionHighlight(editor, {
        section,
        intent,
        document: confirmedDocument.current,
        sections: sectionsRef.current,
        blockIds: blockIds.current,
      });
      const previousRevision = serverRevision.current;
      setAiAnalysis((current) => {
        if (!intent.aiId || !current || current.revision !== previousRevision || revision !== previousRevision + 1) return null;
        const remaining = current.recommendations.filter((item) => item.id !== intent.aiId && !next.some((saved) => rangesOverlap(confirmedDocument.current, saved.selection.range, item.selection.range)));
        return { ...current, revision, recommendations: remaining };
      });
      sectionsRef.current = next;
      setSections(next);
      serverRevision.current = revision;
      historyRef.current = createDocumentHistory(editor, next, setHistoryAvailability);
      selectionIntent.current = null;
      setSelectionReady(false);
      setSelectionStatus(
        "Section saved. Select another passage to add a section.",
      );
      setPreviewRevision(null);
      setServerState("Saved");
      setDialog(null);
      setError("");
    } finally {
      restoringRef.current = false;
    }
  }

  function chooseSection(id, scroll = false, toggle = false) {
    const next = toggle && activeSection === id ? null : id;
    setActiveSection(next);
    setSidebarOpen(true);
    if (scroll && next) {
      editor
        .getRootElement()
        ?.querySelector(`[data-blog-section="${id}"]`)
        ?.scrollIntoView({ block: "center" });
    }
  }

  function beginAdjustment(id) {
    adjustmentRef.current = id;
    setAdjusting(id);
    selectionIntent.current = null;
    setSelectionReady(false);
    setSelectionStatus(
      id
        ? "Select at least three words for the replacement passage."
        : "Select text to create a premium section.",
    );
    setError("");
  }

  async function manageExistingSection(event) {
    event.preventDefault();
    if (
      !owner ||
      submittingSection.current ||
      syncBlocked.current ||
      authStatus !== "authenticated"
    )
      return;
    submittingSection.current = true;
    const intent = dialog;
    let controller;
    let sent = false;
    try {
      if (
        (hasUnsavedChanges.current || activeSave.current) &&
        !(await saveServerDraft())
      )
        return;
      if (pendingMutation.current || hasUnsavedChanges.current)
        throw new Error("Finish saving the article first.");
      if (intent.mode === "adjust" && intent.revision !== revisionRef.current)
        throw new Error("The article changed. Select the replacement again.");
      const current = sectionsRef.current.find(
        (item) => item.id === intent.sectionId,
      );
      const body = sectionChange(
        intent,
        current,
        confirmedDocument.current,
        sectionsRef.current,
        ownerFrozen,
        limits,
      );
      if (
        (intent.mode === "price" && body.price_minor === current.price_minor) ||
        (intent.mode === "adjust" &&
          sameTextSelection(body.selection, current.selection))
      ) {
        setDialog(null);
        beginAdjustment(null);
        return;
      }
      controller = new AbortController();
      mutationAbort.current = controller;
      pendingMutation.current = true;
      setBusy(true);
      setError("");
      editor.setEditable(false);
      const session = await getCurrentUser({ signal: controller.signal });
      if (session.user.id !== user.id || session.context !== authContext)
        throw new Error("Your session changed. Sign in again.");
      sent = true;
      const result = await persistSectionChange(owner.id, current, body, {
        context: authContext,
        expectedRevision: serverRevision.current,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const latest = result.latest;
      if (latest && latest.revision <= serverRevision.current)
        throw new Error(
          "The result is still uncertain. Reopen the blog to check the saved section before trying again.",
        );
      const next =
        latest?.sections ??
        sectionsRef.current.flatMap((item) =>
          item.id !== current.id
            ? [item]
            : result.section
              ? [result.section]
              : [],
        );
      const document = latest?.document ?? confirmedDocument.current;
      validateSectionRanges(document, next);
      if (
        next.some(
          (item) =>
            item.content_id !== owner.id ||
            item.currency !== "INR" ||
            (item.price_minor !== null &&
              (!Number.isSafeInteger(item.price_minor) ||
                item.price_minor <= 0)),
        )
      )
        throw new Error("The latest sections could not be validated.");
      restoringRef.current = true;
      try {
        reconcileSectionHighlights(
          editor,
          latest ? "reload" : intent.mode,
          current.id,
          document,
          blockIds.current,
          next,
        );
        setAiAnalysis(null);
        sectionsRef.current = next;
        setSections(next);
        confirmedDocument.current = document;
        setSavedDocument(document);
        serverRevision.current = latest?.revision ?? result.revision;
        if (latest) {
          setTitle(latest.title);
          setDescription(latest.description);
          setCategory(latest.category || "");
          setLifecycle(latest.status);
        }
        if (latest || intent.mode !== "price")
          historyRef.current = createDocumentHistory(editor, next, setHistoryAvailability);
      } finally {
        restoringRef.current = false;
      }
      setActiveSection(
        next.some((item) => item.id === current.id) ? current.id : null,
      );
      setPreviewRevision(null);
      setServerState("Saved");
      setDialog(null);
      beginAdjustment(null);
      if (latest && !result.applied)
        setError(
          "The blog changed elsewhere. The latest saved version is shown. Review it before trying again.",
        );
    } catch (problem) {
      if (controller?.signal.aborted) return;
      if (sent && ![400, 401, 403, 429].includes(problem.status)) {
        syncBlocked.current = true;
        setServerState("Sync required");
        setError(
          "The section change could not be verified. Reopen the blog to check its saved state before trying again.",
        );
      } else {
        setError(problem.message || "The section could not be saved.");
      }
    } finally {
      submittingSection.current = false;
      if (controller && !controller.signal.aborted) {
        pendingMutation.current = false;
        setBusy(false);
        editor.setEditable(!ownerFrozen);
      }
    }
  }

  const managementDisabled =
    busy ||
    authStatus !== "authenticated" ||
    ["Sync required", "Conflict detected", "Save failed"].includes(serverState);
  const dialogTitle = {
    create: "Monetize selection",
    price: "Edit price",
    adjust: "Review replacement passage",
    remove: "Remove monetization?",
  };
  const tools = [
    ["Bold", Bold, "bold"],
    ["Italic", Italic, "italic"],
    ["Underline", Underline, "underline"],
    ["Strikethrough", Strikethrough, "strikethrough"],
  ];
  return (
    <>
      <header className="blog-header">
        <Link
          href={returnTo}
          className="blog-back"
          aria-label={returnTo === "/library" ? "Back to My Library" : "Back to Content Studio"}
          onClick={(event) => {
            if (
              hasUnsavedChanges.current &&
              !window.confirm("Your draft is not saved. Leave the editor?")
            ) {
              event.preventDefault();
            }
          }}
        >
          <ArrowLeft size={18} />
        </Link>
        <strong>Create a blog</strong>
        <span className="blog-save-state" role="status">
          {serverState}
        </span>
        {!owner ? (
          <button
            type="button"
            className="blog-create-draft"
            disabled={
              busy ||
              authStatus !== "authenticated" ||
              !recoveryLoaded ||
              !!recoveryError
            }
            onClick={createServerDraft}
          >
            Create draft
          </button>
        ) : (
          <div className="blog-header-actions" aria-label="Blog actions">
            <button
              type="button"
              className="blog-action-secondary"
              disabled={
                busy ||
                ownerFrozen ||
                serverState === "Saved" ||
                ["Save failed", "Conflict detected", "Sync required"].includes(
                  serverState,
                )
              }
              onClick={saveServerDraft}
            >
              <Save size={15} aria-hidden="true" /> Save
            </button>
            <button
              type="button"
              className="blog-action-secondary"
              disabled={busy || serverState !== "Saved"}
              onClick={openServerPreview}
            >
              <Eye size={15} aria-hidden="true" /> Preview
            </button>
            {lifecycle === "published" && <Link className="blog-action-secondary" href={`/content/${owner.id}`}>View publication</Link>}
            <button
              type="button"
              className="blog-action-primary"
              disabled={busy}
              onClick={() => setLifecycleDialog(blogPublicationChecklist({ title, document: confirmedDocument.current, sections: sectionsRef.current, revision: serverRevision.current, previewRevision, saved: serverState === "Saved" && !hasUnsavedChanges.current, pending: busy || pendingMutation.current || !!activeSave.current || submittingSection.current, blocked: syncBlocked.current, limits }))}
            >
              <ArrowUpRight size={15} aria-hidden="true" />
              {lifecycle === "published"
                ? "Unpublish"
                : lifecycle === "unpublished"
                  ? "Republish"
                  : "Publish"}
            </button>
          </div>
        )}
        <button
          className="blog-sidebar-toggle"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          aria-label={
            sidebarOpen
              ? "Close monetization sidebar"
              : "Open monetization sidebar"
          }
        >
          {sidebarOpen ? (
            <PanelRightClose size={18} />
          ) : (
            <PanelRightOpen size={18} />
          )}
        </button>
      </header>
      <div
        className="blog-toolbar"
        role="toolbar"
        aria-label="Editor formatting"
      >
        <button
          title="Undo"
          aria-label="Undo"
          disabled={!canWrite || ownerFrozen || busy || !historyAvailability.canUndo}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)}
        >
          <Undo2 size={17} />
        </button>
        <button
          title="Redo"
          aria-label="Redo"
          disabled={!canWrite || ownerFrozen || busy || !historyAvailability.canRedo}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)}
        >
          <Redo2 size={17} />
        </button>
        <span className="blog-divider" />
        {tools.map(([label, Icon, format]) => (
          <button
            key={label}
            title={label}
            aria-label={label}
            disabled={!canWrite || ownerFrozen || busy}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, format)}
          >
            <Icon size={17} />
          </button>
        ))}
        <span className="blog-divider" />
        <button
          className="blog-monetize"
          disabled={
            !adjusting ||
            !owner ||
            ownerFrozen ||
            busy ||
            !selectionReady ||
            authStatus !== "authenticated" ||
            ["Conflict detected", "Save failed", "Sync required"].includes(
              serverState,
            )
          }
          title={adjusting ? selectionStatus : "Manual monetization is temporarily unavailable."}
          aria-describedby="blog-selection-status"
          onMouseDown={(event) => event.preventDefault()}
          onClick={openSelection}
        >
          <LockKeyhole size={16} />{" "}
          {adjusting ? "Review selection" : "Monetize selection"}
        </button>
        <Tooltip title="AI Monetization" description="Let AI recommend valuable passages to monetize and suggest individual prices." icon={Sparkles} disabledTrigger={!owner || ownerFrozen || busy || serverState !== "Saved" || authStatus !== "authenticated"}>
          {(tooltipProps) => <button type="button" className="blog-ai-monetize" disabled={!owner || ownerFrozen || busy || serverState !== "Saved" || authStatus !== "authenticated"} onClick={() => setAiConfirmation(true)} {...tooltipProps}><Sparkles size={16} aria-hidden="true" /> AI Monetization</button>}
        </Tooltip>
        {adjusting && (
          <button
            type="button"
            className="blog-cancel-adjustment"
            disabled={busy}
            onClick={() => beginAdjustment(null)}
          >
            Cancel adjustment
          </button>
        )}
      </div>
      <span
        id="blog-selection-status"
        className="blog-selection-status"
        role="status"
      >
        {selectionStatus}
      </span>
      {showPublicNotice && !ownerFrozen && (
        <FloatingNotice
          tone="warning"
          onDismiss={() => setShowPublicNotice(false)}
        >
          {!owner
            ? recovery && !recovery.contentId
              ? "Restore your previous draft details and text to retry safely, or check Studio."
              : "Add a title and description, then create your draft to start writing. These details will be public when you publish."
            : "Your title, description and category will be public when published."}
        </FloatingNotice>
      )}
      {!owner && recoveryError && showRecoveryError && (
        <FloatingNotice onDismiss={() => setShowRecoveryError(false)}>
          {recoveryError} Draft creation is unavailable until recovery storage
          is accessible.
        </FloatingNotice>
      )}
      {!owner && recovery && showRecoveryNotice && (
        <FloatingNotice
          tone="warning"
          onDismiss={() => setShowRecoveryNotice(false)}
        >
          <span>
            A previous draft creation may have succeeded.{" "}
            {recovery.contentId ? (
              <Link href={`/studio/blog/${recovery.contentId}`}>
                Open the confirmed draft
              </Link>
            ) : (
              "Restore the exact original text and details to retry, or check Studio."
            )}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  "Discard this recovery record? If the earlier request succeeded, creating another draft may produce a duplicate.",
                )
              ) {
                try {
                  clearBlogRecovery(window.localStorage, user.id);
                  setRecovery(null);
                  creationIntent.current = null;
                  setServerState("Not saved");
                  setError("");
                } catch {
                  setRecoveryError(
                    "Unable to clear draft recovery information.",
                  );
                }
              }
            }}
          >
            Discard recovery record
          </button>
        </FloatingNotice>
      )}
      <main className="blog-layout">
        <div className="blog-writing">
          <input
            className="blog-title"
            aria-label="Article title"
            placeholder="Write something valuable."
            maxLength={160}
            value={title}
            disabled={ownerFrozen || busy}
            onChange={(event) => {
              setTitle(event.target.value);
              markDirty();
            }}
          />
          <input
            className="blog-subtitle"
            aria-label="Public description"
            placeholder="Add a public description..."
            maxLength={1000}
            value={description}
            disabled={ownerFrozen || busy}
            onChange={(event) => {
              setDescription(event.target.value);
              markDirty();
            }}
          />
          <input
            className="blog-subtitle"
            aria-label="Category slug"
            placeholder="Category slug (optional)"
            maxLength={48}
            value={category}
            disabled={ownerFrozen || busy}
            onChange={(event) => {
              setCategory(event.target.value);
              markDirty();
            }}
          />
          <div
            className={`blog-body${canWrite ? "" : " blog-body-locked"}`}
            onClick={(event) => {
              const id = event.target.closest?.("[data-blog-section]")?.dataset
                .blogSection;
              if (sections.some((item) => item.id === id))
                chooseSection(id, false, true);
            }}
          >
            <RichTextPlugin
              contentEditable={
                <ContentEditable
                  className="blog-content"
                  aria-label="Article body"
                  aria-placeholder="Start writing..."
                  placeholder={
                    <div className="blog-placeholder">Start writing...</div>
                  }
                />
              }
              ErrorBoundary={LexicalErrorBoundary}
            />
            {!canWrite && (
              <div className="blog-writing-prompt">
                <LockKeyhole size={20} aria-hidden="true" />
                <strong>Your writing space is ready</strong>
                <span>
                  Save your title and description as a draft to start writing
                  your article.
                </span>
              </div>
            )}
          </div>
        </div>
        {sidebarOpen && (
          <aside className="blog-sidebar">
            <div className="blog-sidebar-title">
              <h2>Monetized sections</h2>
              <button
                aria-label="Close monetization sidebar"
                onClick={() => setSidebarOpen(false)}
              >
                <PanelRightClose size={17} />
              </button>
            </div>
            {aiAnalysis && aiAnalysis.recommendations.length > 0 && (
              <div className="blog-ai-results"><h3>AI suggestions</h3><p>Suggestions are advisory. Select a passage manually to review it before monetizing.</p>{aiHighlightSupported === false && <p role="status">Passage colors are unavailable in this browser. Use Locate &amp; review to select a suggestion.</p>}<div className="blog-ai-legend"><span><i className="blog-ai-swatch" /> AI suggestion</span><span><i className="blog-premium-swatch" /> Monetized</span></div>{aiAnalysis.recommendations.map((item) => <section className={`blog-section blog-ai-card${activeAiSuggestion === item.id ? " is-active" : ""}`} key={item.id} onMouseEnter={() => setActiveAiSuggestion(item.id)} onClick={(event) => { if (!event.target.closest("button")) activateAiSuggestion(item.id); }}><strong>{item.description || "Suggested passage"}</strong><p>{validateTextRange(savedDocument, item.selection.range).text}</p><small>Score: {item.score}/100 ? {formatPricePaise(item.suggested_price_minor)}</small><p>{item.reason}</p><p>{item.price_reason}</p><button type="button" disabled={busy || ownerFrozen || serverState !== "Saved"} onClick={() => { activateAiSuggestion(item.id); reviewAiRecommendation(item); }}>Locate &amp; review</button><button type="button" disabled={busy || ownerFrozen || serverState !== "Saved" || !selectionReady} onClick={() => reviewAiRecommendation(item, true)}>Review selected passage</button><button type="button" onClick={() => setAiAnalysis((current) => current && ({ ...current, recommendations: current.recommendations.filter((entry) => entry.id !== item.id) }))}>Dismiss</button></section>)}</div>
            )}
            {ownerFrozen && sections.length > 0 && (
              <p className="blog-empty">
                After first publication, only prices can change. Every section
                must keep a price.
              </p>
            )}
            {sections.length === 0 ? (
              <p className="blog-empty">
                Select at least three words in your article to create a premium
                section.
              </p>
            ) : (
              sections.map((section, index) => {
                const { text } = validateTextRange(
                  savedDocument,
                  section.selection.range,
                );
                const label = `Section ${index + 1}`;
                return (
                  <section
                    className={`blog-section${activeSection === section.id ? " blog-section-active" : ""}`}
                    key={section.id}
                  >
                    <div>
                      <button
                        type="button"
                        aria-pressed={activeSection === section.id}
                        onClick={() => chooseSection(section.id, true, true)}
                      >
                        <LockKeyhole size={14} /> {label}
                      </button>
                      <b>
                        {section.price_minor === null
                          ? "Unpriced"
                          : formatPricePaise(section.price_minor)}
                      </b>
                    </div>
                    <p className="blog-section-excerpt">{text}</p>
                    <small>{text.trim().split(/\s+/u).length} words</small>
                    <div className="blog-section-actions">
                      <button
                        type="button"
                        disabled={managementDisabled}
                        onClick={() => {
                          chooseSection(section.id);
                          setError("");
                          setDialog({
                            mode: "price",
                            sectionId: section.id,
                            price:
                              section.price_minor === null
                                ? ""
                                : formatPricePaise(section.price_minor).slice(
                                    1,
                                  ),
                          });
                        }}
                      >
                        Edit price
                      </button>
                      <button
                        type="button"
                        disabled={managementDisabled || ownerFrozen}
                        onClick={() => {
                          chooseSection(section.id);
                          beginAdjustment(section.id);
                        }}
                      >
                        Adjust selection
                      </button>
                      <button
                        type="button"
                        disabled={managementDisabled || ownerFrozen}
                        onClick={() => {
                          chooseSection(section.id);
                          setError("");
                          setDialog({ mode: "remove", sectionId: section.id });
                        }}
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                  </section>
                );
              })
            )}
            <div className="blog-summary">
              <span>
                Total sections <strong>{sections.length}</strong>
              </span>
              <span>
                Total unlock cost{" "}
                <strong>
                  {formatPricePaise(
                    sections.reduce(
                      (sum, section) => sum + (section.price_minor || 0),
                      0,
                    ),
                  )}
                </strong>
              </span>
            </div>
          </aside>
        )}
      </main>
      <footer className="blog-status">
        <span>
          {stats.words} words · {stats.characters} characters ·{" "}
          {Math.ceil(stats.words / 200)} min read
        </span>
        <span>
          {sections.length} saved sections · {serverState}
        </span>
      </footer>
      {publicationSuccess && <FloatingNotice tone="success" onDismiss={() => setPublicationSuccess("")}>Your blog was {publicationSuccess} successfully.</FloatingNotice>}
      {error && !dialog && (
        <FloatingNotice onDismiss={() => setError("")}>{error}</FloatingNotice>
      )}
      {dialog && (
        <dialog
          className="blog-dialog"
          ref={dialogRef}
          aria-labelledby="blog-section-dialog-title"
          onCancel={(event) => {
            if (busy) {
              event.preventDefault();
              return;
            }
            setDialog(null);
            setError("");
          }}
        >
          <form
            onSubmit={
              dialog.mode === "create"
                ? createConfirmedSelection
                : manageExistingSection
            }
          >
            <h2 id="blog-section-dialog-title">{dialogTitle[dialog.mode]}</h2>
            <p>
              {dialog.mode === "remove"
                ? "This will make the selected passage freely accessible if the blog is subsequently published. Your original text will be kept."
                : dialog.mode === "adjust"
                  ? "The section keeps its current price and moves to this passage."
                  : "Set the price readers will pay to unlock this part of your article."}
            </p>
            {dialog.text && (
              <div className="blog-selection-preview">{dialog.text}</div>
            )}
            {dialog.aiId && <label>Section name<input maxLength={100} disabled={busy} value={dialog.label} onChange={(event) => setDialog({ ...dialog, label: event.target.value })} /></label>}
            {(dialog.mode === "create" || dialog.mode === "price") && (
              <label>
                Price in INR{" "}
                {!ownerFrozen && <span>(optional for drafts)</span>}
                <input
                  inputMode="decimal"
                  disabled={busy}
                  placeholder="e.g. 5.50"
                  value={dialog.price}
                  onChange={(event) =>
                    setDialog({ ...dialog, price: event.target.value })
                  }
                />
              </label>
            )}
            {error && (
              <FloatingNotice onDismiss={() => setError("")}>
                {error}
              </FloatingNotice>
            )}
            <div className="blog-dialog-actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setDialog(null);
                  setError("");
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  busy ||
                  [
                    "Sync required",
                    "Conflict detected",
                    "Save failed",
                  ].includes(serverState)
                }
              >
                {busy
                  ? "Saving…"
                  : dialog.mode === "remove"
                    ? "Remove monetization"
                    : dialog.aiId
                      ? "Accept recommendation"
                      : "Save section"}
              </button>
            </div>
          </form>
        </dialog>
      )}
      {lifecycleDialog && <BlogLifecycleDialog unpublish={lifecycle === "published"} busy={busy} canConfirm={serverState === "Saved"} onClose={() => setLifecycleDialog(null)} onConfirm={changePublication} checklist={lifecycleDialog} />}
      {aiConfirmation && <AIConfirmation key={`${owner?.id}:${changeVersion}:${authContext}`} canGenerate={aiAvailable(aiReadiness) && serverState === "Saved" && !busy && !ownerFrozen} onConfirm={generateBlogRecommendations} onClose={() => setAiConfirmation(false)} />}
      {preview && (
        <BlogPreview preview={preview} onClose={() => setPreview(null)} />
      )}
    </>
  );
}

function AuthenticatedBlogEditor({ owner, returnTo }) {
  const blockIds = useRef(new Map());
  const config = {
    ...createBlogEditorConfig(),
    ...(owner
      ? { editorState: () => $initializeOwnerBlog(owner, blockIds.current) }
      : {}),
  };
  return (
    <LexicalComposer initialConfig={config}>
      <div className="blog-editor">
        <EditorControls owner={owner} blockIds={blockIds} returnTo={returnTo} />
      </div>
    </LexicalComposer>
  );
}

export default function BlogEditor({ owner = null, returnTo = "/studio" }) {
  const { status, user, authContext } = useAuth();
  if (status === "loading")
    return (
      <main className="blog-integration-state" role="status">
        Restoring your session...
      </main>
    );
  if (status !== "authenticated" || !user?.id)
    return (
      <main className="blog-integration-state">
        <h1>Sign in to create a blog</h1>
        <Link href="/login" className="button dark">
          Log in
        </Link>
      </main>
    );
  return (
    <AuthenticatedBlogEditor
      key={`${user.id}:${authContext}:${owner?.id || "new"}`}
      owner={owner}
      returnTo={returnTo}
    />
  );
}
