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
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  $setSelection,
  COMMAND_PRIORITY_CRITICAL,
  FORMAT_TEXT_COMMAND,
  REDO_COMMAND,
  UNDO_COMMAND,
} from "lexical";
import { MarkNode } from "@lexical/mark";
import {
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
} from "lucide-react";
import {
  $indexMonetization,
  $monetizeSelection,
  $removeMonetization,
} from "../utils/annotations";
import { createDocumentHistory } from "../utils/history";
import { formatPricePaise, parsePricePaise } from "../utils/price";
import {
  $serializeBlogDocument,
  $restoreBlogDocument,
} from "../utils/lexicalDocument";
import {
  createBlog,
  updateBlog,
  getBlogPreview,
  publishBlog,
  unpublishBlog,
} from "../services/blog.service";
import { getCurrentUser } from "@/lib/api/auth";
import { useAuth } from "@/hooks/useAuth";
import BlogPreview from "./BlogPreview";
import {
  fingerprintBlog,
  readBlogRecovery,
  saveBlogRecovery,
  clearBlogRecovery,
} from "../services/blogRecovery";

const lexicalConfig = {
  namespace: "GranulaBlogEditor",
  nodes: [MarkNode],
  theme: {
    paragraph: "blog-paragraph",
    text: {
      bold: "blog-bold",
      italic: "blog-italic",
      underline: "blog-underline",
      strikethrough: "blog-strike",
    },
    mark: "blog-mark",
  },
  onError(error) {
    throw error;
  },
};

function EditorControls({ owner, blockIds }) {
  const [editor] = useLexicalComposerContext();
  const router = useRouter();
  const { status: authStatus, user } = useAuth();
  const [title, setTitle] = useState(owner?.title || "");
  const [description, setDescription] = useState(owner?.description || "");
  const [category, setCategory] = useState(owner?.category || "");
  const [serverState, setServerState] = useState(
    owner ? "Saved" : "Local draft",
  );
  const [busy, setBusy] = useState(false);
  const [changeVersion, setChangeVersion] = useState(0);
  const [preview, setPreview] = useState(null);
  const [previewRevision, setPreviewRevision] = useState(null);
  const serverRevision = useRef(owner?.revision || null);
  const creationIntent = useRef(null);
  const [recovery, setRecovery] = useState(null);
  const [recoveryLoaded, setRecoveryLoaded] = useState(!!owner);
  const [recoveryError, setRecoveryError] = useState("");
  const pendingMutation = useRef(false);
  const syncBlocked = useRef(false);
  const mutationAbort = useRef(null);
  const ownerFrozen = !!owner && owner.status !== "draft";
  const [sections, setSections] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState("");
  const [stats, setStats] = useState({ words: 0, characters: 0 });
  const sectionsRef = useRef([]);
  const pendingRef = useRef(null);
  const revisionRef = useRef(0);
  const restoringRef = useRef(false);
  const historyRef = useRef(null);
  const dialogRef = useRef(null);
  const hasUnsavedChanges = useRef(false);

  useEffect(() => {
    editor.setEditable(!ownerFrozen);
    return () => {
      mutationAbort.current?.abort();
    };
  }, [editor, ownerFrozen]);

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
    hasUnsavedChanges.current = true;
    setPreviewRevision(null);
    revisionRef.current += 1;
    setChangeVersion((value) => value + 1);
    if (owner && !syncBlocked.current) setServerState("Unsaved changes");
  }

  const saveServerDraft = useCallback(async () => {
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
      return;
    let body;
    try {
      if (!title.trim() || title.trim().length > 160)
        throw new Error("Add a title of up to 160 characters.");
      if (
        description.length > 1000 ||
        (category && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category))
      )
        throw new Error("Check the description and category slug.");
      const document = editor
        .getEditorState()
        .read(() => $serializeBlogDocument(blockIds.current));
      body = {
        title: title.trim(),
        description,
        category: category || null,
        document,
        text_section_ranges: [],
      };
    } catch (problem) {
      setError(problem.message);
      setServerState("Unsaved changes");
      return;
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
      if (
        result.status !== "draft" ||
        result.sections.length ||
        result.title !== body.title ||
        result.description !== body.description ||
        (result.category || null) !== body.category ||
        JSON.stringify(result.document) !== JSON.stringify(body.document)
      ) {
        throw new Error("The saved draft differs from the submitted document.");
      }
      serverRevision.current = result.revision;
      if (revisionRef.current === version) {
        hasUnsavedChanges.current = false;
        setServerState("Saved");
      } else {
        setServerState("Unsaved changes");
        setChangeVersion((value) => value + 1);
      }
    } catch (problem) {
      if (!controller.signal.aborted) {
        syncBlocked.current = true;
        setServerState(
          problem.status === 412 ? "Conflict detected" : "Save failed",
        );
        setError(
          problem.status === 412
            ? "This draft changed elsewhere. Copy your unsaved text before reopening the latest version."
            : "Save could not be confirmed. Copy your unsaved text and reopen the draft before trying again.",
        );
      }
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
        router.replace(`/studio/blog/${record.contentId}`);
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
      router.replace(`/studio/blog/${result.id}`);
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
        editor.setEditable(true);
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
      if (result.sections.length)
        throw new Error(
          "Section preview requires the supported section editor.",
        );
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
    if (!owner || busy || serverState !== "Saved" || syncBlocked.current)
      return;
    const unpublish = owner.status === "published";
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
    if (
      !window.confirm(
        unpublish
          ? "Unpublish this blog? Existing purchases remain accessible."
          : "Publish this blog? After first publication, the text, metadata and section selections are frozen; prices may still be updated.",
      )
    )
      return;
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
      await mutate(owner.id, {
        context: session.context,
        expectedRevision: serverRevision.current,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        completed = true;
        hasUnsavedChanges.current = false;
        window.location.reload();
      }
    } catch {
      if (!controller.signal.aborted) {
        syncBlocked.current = true;
        setServerState("Sync required");
        setError(
          "The publication result could not be confirmed. Reopen this draft to check its status.",
        );
      }
    } finally {
      pendingMutation.current = false;
      if (!controller.signal.aborted) {
        if (!completed) editor.setEditable(!ownerFrozen);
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
      if (!historyRef.current) return;
      restoringRef.current = true;
      const restored = historyRef.current[direction]();
      if (restored) {
        sectionsRef.current = restored;
        setSections(restored);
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
    [owner],
  );

  useEffect(() => {
    historyRef.current = createDocumentHistory(editor);
    const unregister = editor.registerUpdateListener(
      ({ editorState, dirtyElements, dirtyLeaves }) => {
        editorState.read(() => {
          const text = $getRoot().getTextContent();
          setStats({
            words: text.trim() ? text.trim().split(/\s+/u).length : 0,
            characters: Array.from(text).length,
          });
        });
        if (restoringRef.current || (!dirtyElements.size && !dirtyLeaves.size))
          return;
        hasUnsavedChanges.current = true;
        setPreviewRevision(null);
        revisionRef.current += 1;
        if (owner && !syncBlocked.current) {
          setServerState("Unsaved changes");
          setChangeVersion((value) => value + 1);
        }
        const ids = editorState.read(() => $indexMonetization());
        const source = pendingRef.current || sectionsRef.current;
        const next = source.filter((section) => ids.has(section.id));
        pendingRef.current = null;
        sectionsRef.current = next;
        setSections(next);
        historyRef.current?.record(next);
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
    return () => {
      unregister();
      undo();
      redo();
    };
  }, [editor, restoreHistory, owner]);

  useEffect(() => {
    if (dialog && dialogRef.current && !dialogRef.current.open)
      dialogRef.current.showModal();
  }, [dialog]);

  function openSelection() {
    setError("");
    editor.getEditorState().read(() => {
      const selection = $getSelection();
      if (
        !$isRangeSelection(selection) ||
        selection.isCollapsed() ||
        !selection.getTextContent().trim()
      ) {
        setError("Select text to monetize.");
        return;
      }
      setDialog({
        selection: selection.clone(),
        revision: revisionRef.current,
        text: selection.getTextContent(),
        price: "",
        label: "",
        teaser: "",
      });
    });
  }

  function confirmSelection(event) {
    event.preventDefault();
    try {
      const pricePaise = parsePricePaise(dialog.price);
      if (dialog.editId) {
        const next = sectionsRef.current.map((section) =>
          section.id === dialog.editId
            ? {
                ...section,
                pricePaise,
                label: dialog.label.trim(),
                teaser: dialog.teaser.trim(),
                updatedAt: new Date().toISOString(),
              }
            : section,
        );
        sectionsRef.current = next;
        setSections(next);
        historyRef.current?.record(next);
        setDialog(null);
        return;
      }
      if (dialog.revision !== revisionRef.current)
        throw new Error("The selection has changed. Select the text again.");
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const metadata = {
        id,
        pricePaise,
        currency: "INR",
        label: dialog.label.trim(),
        teaser: dialog.teaser.trim(),
        createdAt: now,
        updatedAt: now,
      };
      editor.update(
        () => {
          if (
            !$getNodeByKey(dialog.selection.anchor.key) ||
            !$getNodeByKey(dialog.selection.focus.key)
          )
            throw new Error(
              "The selection is no longer available. Select it again.",
            );
          $setSelection(dialog.selection.clone());
          if ($getSelection().getTextContent() !== dialog.text)
            throw new Error(
              "The selection has changed. Select the text again.",
            );
          $monetizeSelection(id);
          pendingRef.current = [...sectionsRef.current, metadata];
        },
        { discrete: true },
      );
      setDialog(null);
    } catch (problem) {
      pendingRef.current = null;
      setError(problem.message);
    }
  }

  function removeSection(id) {
    editor.update(
      () => {
        $removeMonetization(id);
        pendingRef.current = sectionsRef.current.filter(
          (section) => section.id !== id,
        );
      },
      { discrete: true },
    );
  }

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
          href="/explore"
          className="blog-back"
          aria-label="Back to Explore"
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
          <>
            <button
              type="button"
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
              Save
            </button>
            <button
              type="button"
              disabled={busy || serverState !== "Saved"}
              onClick={openServerPreview}
            >
              Preview
            </button>
            <button
              type="button"
              disabled={busy || serverState !== "Saved"}
              onClick={changePublication}
            >
              {owner.status === "published"
                ? "Unpublish"
                : owner.status === "unpublished"
                  ? "Republish"
                  : "Publish"}
            </button>
          </>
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
          disabled={ownerFrozen || busy}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)}
        >
          <Undo2 size={17} />
        </button>
        <button
          title="Redo"
          aria-label="Redo"
          disabled={ownerFrozen || busy}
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
            disabled={ownerFrozen || busy}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, format)}
          >
            <Icon size={17} />
          </button>
        ))}
        <span className="blog-divider" />
        <button
          className="blog-monetize"
          disabled={!!owner || busy}
          onMouseDown={(event) => event.preventDefault()}
          onClick={openSelection}
        >
          <LockKeyhole size={16} /> Monetize selection
        </button>
      </div>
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
          <p className="blog-integration-note">
            Your title, description and category will be public when published.
          </p>
          {!owner && recoveryError && (
            <p role="alert" className="blog-integration-note">
              {recoveryError} Draft creation is unavailable until recovery
              storage is accessible.
            </p>
          )}
          {!owner && recovery && (
            <div className="blog-integration-note" role="status">
              A previous draft creation may have succeeded.{" "}
              {recovery.contentId ? (
                <Link href={`/studio/blog/${recovery.contentId}`}>
                  Open the confirmed draft
                </Link>
              ) : (
                "Retry only with the exact original text and metadata, or inspect Studio."
              )}{" "}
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
                      setServerState("Local draft");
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
            </div>
          )}
          {owner && (
            <p className="blog-integration-note">
              {ownerFrozen
                ? "This publication is frozen after its first publication."
                : "This server draft saves supported paragraph text and formatting. Server-backed premium section editing is not yet connected."}
            </p>
          )}
          <div className="blog-body">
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
            {sections.length === 0 ? (
              <p className="blog-empty">
                No monetized sections yet. Select part of your article and
                assign a price.
              </p>
            ) : (
              sections.map((section, index) => (
                <section className="blog-section" key={section.id}>
                  <div>
                    <strong>
                      <LockKeyhole size={14} />{" "}
                      {section.label || `Section ${index + 1}`}
                    </strong>
                    <b>{formatPricePaise(section.pricePaise)}</b>
                  </div>
                  <button
                    onClick={() => {
                      setError("");
                      setDialog({
                        editId: section.id,
                        text: "",
                        price: String(section.pricePaise / 100),
                        label: section.label || "",
                        teaser: section.teaser || "",
                      });
                    }}
                  >
                    Edit
                  </button>
                  <button onClick={() => removeSection(section.id)}>
                    <Trash2 size={14} /> Remove
                  </button>
                </section>
              ))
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
                      (sum, section) => sum + section.pricePaise,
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
          {sections.length} local selections · {serverState}
        </span>
      </footer>
      {error && !dialog && (
        <p className="blog-notice" role="alert">
          {error}
        </p>
      )}
      {dialog && (
        <dialog
          className="blog-dialog"
          ref={dialogRef}
          onCancel={() => {
            setDialog(null);
            setError("");
          }}
        >
          <form onSubmit={confirmSelection}>
            <h2>
              {dialog.editId ? "Edit monetization" : "Monetize selection"}
            </h2>
            <p>
              Set the price readers will pay to unlock this part of your
              article.
            </p>
            {dialog.text && (
              <div className="blog-selection-preview">{dialog.text}</div>
            )}
            <label>
              Price in INR
              <input
                required
                inputMode="decimal"
                value={dialog.price}
                onChange={(event) =>
                  setDialog({ ...dialog, price: event.target.value })
                }
              />
            </label>
            <label>
              Section label <span>(optional)</span>
              <input
                value={dialog.label}
                onChange={(event) =>
                  setDialog({ ...dialog, label: event.target.value })
                }
              />
            </label>
            <label>
              Public teaser <span>(optional)</span>
              <input
                value={dialog.teaser}
                onChange={(event) =>
                  setDialog({ ...dialog, teaser: event.target.value })
                }
              />
            </label>
            {error && (
              <p role="alert" className="blog-dialog-error">
                {error}
              </p>
            )}
            <div className="blog-dialog-actions">
              <button
                type="button"
                onClick={() => {
                  setDialog(null);
                  setError("");
                }}
              >
                Cancel
              </button>
              <button type="submit">Confirm</button>
            </div>
          </form>
        </dialog>
      )}
      {preview && (
        <BlogPreview preview={preview} onClose={() => setPreview(null)} />
      )}
    </>
  );
}

function AuthenticatedBlogEditor({ owner }) {
  const blockIds = useRef(new Map());
  const config = owner
    ? {
        ...lexicalConfig,
        editorState: () =>
          $restoreBlogDocument(owner.document, blockIds.current),
      }
    : lexicalConfig;
  return (
    <LexicalComposer initialConfig={config}>
      <div className="blog-editor">
        <EditorControls owner={owner} blockIds={blockIds} />
      </div>
    </LexicalComposer>
  );
}

export default function BlogEditor({ owner = null }) {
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
    />
  );
}
